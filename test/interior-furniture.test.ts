import type {MeshRange, Recipe} from '../public/space/interior/model.ts';
import {meshOf, meshWith} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {PICTURES} from '../shared/lakeside-pictures.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {KINDS, footprint, corners, bareInterior, withoutPieces, withoutRooms, obstaclesOf} from '../shared/furniture.ts';
import {MANTEL} from '../public/space/interior/fireplace.ts';
import {canStep, ceilingHeight, floorArea, onStair} from '../shared/interior.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import {TRIM, SKIRT, stairSkirt} from '../public/space/interior/trim.ts';
import {TUCK, createKit} from '../public/space/interior/furniture-kit.ts';
import {buildFurniture, newelProfile, RECIPES, GROUND, SHADE_PALE, SHADE_WARM, SURFACES, COLOURS, BOOKSHELF_SHELVES, BOOKSHELF_SLOTS} from '../public/space/interior/furniture.ts';
import {sceneText} from '../public/scene-description.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {stubArt} from './space-scene.test.ts';
import {DESK_AREA} from '../shared/lakeside-puzzles.ts';

const openings = viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING);
const build = (interior: Parameters<typeof buildInterior>[1]['interior'] = I) => buildInterior(THREE, {interior, art: stubArt(), openings});
// Runs `fn` with console.warn captured, returning [its result, the warnings].
const warned = <T>(fn: () => T): [T, unknown[][]] => { const warn = console.warn, got: unknown[][] = []; console.warn = (...args) => got.push(args); try { return [fn(), got]; } finally { console.warn = warn; } };
const MESHES = ['furniture-wood', 'furniture-cloth', 'furniture-rug', 'furniture-porcelain', 'furniture-metal', 'furniture-wicker', 'furniture-stone', 'furniture-glass', 'furniture-atlas', 'furniture-pictures', 'shades', 'grounding'];
const LIT_MESHES = ['furniture-wood', 'furniture-cloth', 'furniture-rug', 'furniture-porcelain', 'furniture-metal', 'furniture-wicker', 'furniture-stone', 'furniture-glass', 'furniture-atlas', 'furniture-pictures'];
const NO_SHADE_ALLOWED = new Set([...LIT_MESHES, 'grounding']);
const furniture = (scene: THREE.Object3D) => scene.getObjectByName('furniture');
const groupFor = (scene: THREE.Object3D, id: string) => scene.children.find(o => o.userData?.pieces?.has(id));
const groundGroupFor = (scene: THREE.Object3D, id: string) => scene.children.find(o => o.userData?.grounding?.has(id));
// The vertices of one piece in one of the furniture's meshes, each as {a, d, z, n: [na, nd, nz], colour, light, spill} in the interior frame.
const vertices = (scene: THREE.Object3D, id: string, meshName: string) => {
  const grp = groupFor(scene, id), mesh = grp?.getObjectByName(meshName), range = grp?.userData.pieces.get(id)?.find((r: MeshRange) => r.mesh === meshName);
  if (!range || !mesh) return [];
  const g = meshOf(mesh).geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color'), l = g.getAttribute('light'), s = g.getAttribute('spill'), out = [];
  for (let i = range.first; i < range.first + range.count; i++) out.push({a: p.getX(i), d: -p.getZ(i), z: p.getY(i), n: [n.getX(i), -n.getZ(i), n.getY(i)],
    colour: [c.getX(i), c.getY(i), c.getZ(i)], light: l ? [l.getX(i), l.getY(i), l.getZ(i), l.getW(i)] : null, spill: s ? [s.getX(i), s.getY(i)] : null});
  return out;
};
const mean = (xs: readonly number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
const room = (id: string) => I.rooms.find(r => r.id === id);
const laterRooms = new Set([...(I.furnishLater || []), ...(I.furnishUpper || [])]);
const allQueued = () => [...(I.furnishLater || []), ...(I.furnishUpper || [])];
// The solid pieces of the first build, each inside its own footprint; not the newel, which carries the stair's rail up the flight.
const DRAWN_SOLID = I.furniture.filter(e => !laterRooms.has(e.room) && KINDS[e.kind].standing === 'solid' && RECIPES[e.kind] && e.kind !== 'newel');
// A standing piece's vertices (from every mesh) in its own frame: x across, y deep (it faces −y), z up from its floor; normals likewise.
const local = (scene: THREE.Object3D, id: string) => {
  const e = required(I.furniture.find(x => x.id === id), 'e'), c = Math.cos(e.turn || 0), s = Math.sin(e.turn || 0), floor = required(room(e.room), 'room result').floor * I.floorRise;
  const frame = ([u, v]: readonly number[]) => [u * c + v * s, -u * s + v * c];
  return MESHES.flatMap(m => vertices(scene, id, m)).map(v => {
    const [x, y] = frame([v.a - required(e.at, 'e.at')[0], v.d - required(e.at, 'e.at')[1]]), [nx, ny] = frame(v.n);
    return {x, y, z: v.z - floor, n: [nx, ny, v.n[2]]};
  });
};
const half = (id: string) => { const e = required(I.furniture.find(x => x.id === id), 'e'); return (e.size || KINDS[e.kind].size).map(v => v / 2); };
// The rail's and balusters' vertices: the newel piece's, less its post (within 0.1 m of the newel in plan).
const railOf = (scene: THREE.Object3D) => vertices(scene, 'newel', 'furniture-wood').filter(v => Math.hypot(v.a - I.stairRail.newel[0], v.d - I.stairRail.newel[1]) > .1);
// The rail's height over the flight at depth d: `height` above the treads' line.
const railZ = (d: number) => I.stairRail.height + I.floorRise * (d - I.stair.d[0]) / (I.stair.d[1] - I.stair.d[0]);

test('the furniture is built with the rooms, merged by realistic material bucket', () => {
  const inside = build(), group = furniture(inside.scene);
  assert.equal(inside.furnished, true);
  assert.ok(group, 'a group named furniture');
  assert.ok(group.children.length >= 1 && group.children.length <= MESHES.length, `${group.children.length} meshes`);
  for (const m of group.children) assert.ok(MESHES.includes(m.name), m.name);
  assert.ok(required(inside.furniture, 'inside.furniture').vertices > 0); assert.equal(required(inside.furniture, 'inside.furniture').meshes, group.children.length);
  assert.ok(required(inside.furniture, 'inside.furniture').sets[0].meshes >= 1 && required(inside.furniture, 'inside.furniture').sets[0].meshes <= MESHES.length);
  assert.equal(meshOf(group.getObjectByName('furniture-wood')).material, meshOf(inside.scene.getObjectByName('frames')).material, 'wood takes the shell\'s wood material');
  assert.equal(meshOf(group.getObjectByName('furniture-cloth')).material.side, THREE.DoubleSide, 'cloth is double-sided');
  inside.dispose();
});

test('every solid piece is drawn inside its own footprint, and stands on its floor', () => {
  const inside = build();
  assert.ok(DRAWN_SOLID.length >= 6, DRAWN_SOLID.map(e => e.id).join());
  for (const e of DRAWN_SOLID) {
    const box = inside.pieceBox(e.id), f = required(footprint(e), 'f'), floor = required(room(e.room), 'room result').floor * I.floorRise;
    assert.ok(box, `${e.id} is drawn`);
    for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .02 && box[k][1] <= f[k][1] + .02, `${e.id} ${k} ${box[k]} within ${f[k]}`);
    assert.ok(Math.abs(box.z[0] - floor) <= .02, `${e.id} stands on its floor: ${box.z[0]}`);
    assert.ok(box.z[1] <= floor + KINDS[e.kind].height + .02, `${e.id} no taller than its kind: ${box.z[1]}`);
  }
  inside.dispose();
});

test('furniture vertices carry light and spill, and the sofa\'s side toward the fire takes more fire than its back', () => {
  const inside = build(), wood = meshOf(required(furniture(inside.scene), 'furniture result').getObjectByName('furniture-wood')).geometry;
  assert.ok(wood.getAttribute('light') && wood.getAttribute('spill'));
  assert.equal(wood.getAttribute('light').count, wood.getAttribute('position').count);
  // (the sofa's vertices, by their normals along a: the fire is on the gable wall at a = 0, and the sofa faces it)
  const sofa = MESHES.flatMap(m => vertices(inside.scene, 'sofa', m));
  const toward = sofa.filter(v => v.n[0] < -.9).map(v => required(v.light, 'v.light')[2]), away = sofa.filter(v => v.n[0] > .9).map(v => required(v.light, 'v.light')[2]);
  assert.ok(toward.length > 20 && away.length > 20);
  assert.ok(mean(toward) > mean(away), `fire toward ${mean(toward)} against away ${mean(away)}`);
  inside.dispose();
});

test('the insides of the bookshelf are darker than its sides', () => {
  const inside = build(), vs = vertices(inside.scene, 'bookshelf', 'furniture-wood'), box = required(inside.pieceBox('bookshelf'), 'box');
  const brightness = (v: {a:number; d:number; z:number; colour:number[]; n:number[]}) => mean(v.colour), sideways = vs.filter(v => Math.abs(v.n[0]) > .9);
  // its outer sides stand at the box's ends (less the broken corners); the inner sides and the shelves' ends inside them
  const outer = sideways.filter(v => v.a < box.a[0] + .015 || v.a > box.a[1] - .015), inner = sideways.filter(v => v.a > box.a[0] + .02 && v.a < box.a[1] - .02);
  assert.ok(outer.length >= 8 && inner.length >= 8, `${outer.length} ${inner.length}`);
  assert.ok(mean(inner.map(brightness)) <= TUCK * 1.1 * mean(outer.map(brightness)), `${mean(inner.map(brightness))} against ${mean(outer.map(brightness))}`);
  inside.dispose();
});

test('a cushion is not a box: its top is not flat', () => {
  const inside = build();
  for (const id of ['cushion-window-seat-1', 'cushion-sofa-1']) {
    const vs = vertices(inside.scene, id, 'furniture-cloth');
    // its top: the vertices whose normals point most nearly along the cushion's own up (lying, z; leaning, tilted back)
    const up = vs.reduce((b, v) => v.n[2] > b.n[2] ? v : b).n, top = vs.filter(v => v.n[0] * up[0] + v.n[1] * up[1] + v.n[2] * up[2] > .5);
    const along = top.map(v => v.a * up[0] + v.d * up[1] + v.z * up[2]);
    assert.ok(Math.max(...along) - Math.min(...along) > .02, `${id} top spread ${Math.max(...along) - Math.min(...along)}`);
  }
  inside.dispose();
});

test('the window seat stays under the sill, and the bookshelf clear of the kitchen opening', () => {
  const inside = build(), win = required(I.windows.find(w => w.id === 'living'), 'windows entry');
  assert.ok('sill' in win);
  const {sill} = win;
  for (const id of ['window-seat', 'cushion-window-seat-1', 'cushion-window-seat-2']) assert.ok(required(inside.pieceBox(id), 'pieceBox result').z[1] < sill, `${id} below the sill`);
  const kitchen = required(I.openings.find(o => o.id === 'living-kitchen'), 'kitchen'), shelf = required(inside.pieceBox('bookshelf'), 'shelf');
  assert.ok(shelf.a[1] < kitchen.span[0], `bookshelf ends at ${shelf.a[1]}, the opening starts at ${kitchen.span[0]}`);
  assert.ok(shelf.d[1] <= kitchen.at - I.wall / 2 + 1e-6, `bookshelf within the wall's face: ${shelf.d[1]}`);
  inside.dispose();
});

test('an entry with a kind that has no recipe is skipped without a throw', () => {
  const odd = {...I, furniture: [...I.furniture, {id: 'odd', kind: 'nonesuch', room: 'living', at: [3, 3], turn: 0},
    {id: 'orphan', kind: 'cushion', room: 'living', on: 'no-such-parent'}]};
  const [inside, warnings] = warned(() => build(odd));
  assert.equal(inside.furnished, true);
  assert.equal(warnings.length, 1, 'one warning for the whole build');
  assert.match(String(warnings[0][0]), /odd/); assert.match(String(warnings[0][0]), /orphan/);
  assert.equal(inside.pieceBox('odd'), null); assert.ok(inside.pieceBox('low-table'));
  inside.dispose();
  // and the real blueprint warns of nothing: every kind in it is drawn
  const [plain, none] = warned(() => build()); assert.equal(none.length, 0); plain.dispose();
  for (const e of I.furniture) assert.ok(Object.hasOwn(RECIPES, e.kind), `${e.kind} has a recipe`);
});

test('a recipe that throws is skipped, with one warning, and the rest are drawn', () => {
  const kept = RECIPES.rug;
  RECIPES.rug = () => { throw new Error('a broken rug'); };
  try {
    const [inside, warnings] = warned(() => build());
    assert.equal(inside.furnished, true); assert.equal(warnings.length, 1);
    assert.match(String(warnings[0][0]), /hearth-rug \(a broken rug\)/, 'the warning names the piece and why');
    assert.equal(inside.pieceBox('hearth-rug'), null); assert.ok(inside.pieceBox('bookshelf'));
    inside.dispose();
  } finally { RECIPES.rug = kept; }
});

test('a solid piece whose recipe throws takes everything set on it with it: none drawn, no patch, all named once', () => {
  const recipes = {...RECIPES, sofa: () => { throw new Error('a broken sofa'); }};
  const [inside, warnings] = warned(() => buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes}));
  const gone = ['sofa', 'cushion-sofa-1', 'cushion-sofa-2', 'cushion-sofa-3', 'throw'];
  assert.equal(inside.furnished, true);
  for (const id of gone) assert.equal(inside.pieceBox(id), null, `${id} is not drawn`);
  assert.ok(inside.pieceBox('console') && inside.pieceBox('cushion-armchair-front'), 'the rest are drawn');
  assert.equal(required(furniture(inside.scene), 'furniture result').userData.grounding.has('sofa'), false, 'no patch under the sofa');
  assert.ok(required(furniture(inside.scene), 'furniture result').userData.grounding.has('console'));
  assert.deepEqual([...inside.skipped].sort(), [...gone].sort());
  assert.equal(warnings.length, 1);
  const text = String(warnings[0][0]);
  for (const id of gone) assert.equal(text.split(new RegExp(`(?<![\\w-])${id} \\(`)).length - 1, 1, `${id} named once: ${text}`);
  assert.match(text, /sofa \(a broken sofa\)/);
  // the walker's plan without them: the sofa's floor is open, the console and the armchairs still stop it
  const plan = withoutPieces(I, inside.skipped);
  assert.equal(floorArea(plan, 0, [4.95, 3.5]), true);
  for (const id of ['console', 'armchair-front', 'armchair-back']) assert.equal(floorArea(plan, 0, required(required(I.furniture.find(e => e.id === id), 'furniture entry').at, 'fixture')), false, id);
  inside.dispose();
  const [whole] = warned(() => build()); assert.deepEqual(whole.skipped, [], 'nothing skipped on the real blueprint'); whole.dispose();
});

test('the mantel\'s pieces stand on its shelf in front of the breast, none of them in the stone or past the shelf\'s edge', () => {
  const inside = build(), fp = I.fireplace, face = fp.a + fp.breast.depth, front = face - MANTEL.into + MANTEL.depth, top = fp.mantel;
  for (const id of ['clock', 'jug', 'candlestick-1', 'candlestick-2']) {
    const box = required(inside.pieceBox(id), 'box');
    assert.ok(box.a[0] >= face - .001, `${id} reaches back to ${box.a[0]}, the breast's face is at ${face}`);
    assert.ok(box.a[1] <= front + .001, `${id} reaches out to ${box.a[1]}, the shelf's front is at ${front}`);
    assert.ok(Math.abs(box.z[0] - top) <= .001, `${id} stands on the shelf's top: ${box.z[0]}`);
    assert.ok(box.d[0] >= fp.d - MANTEL.width / 2 && box.d[1] <= fp.d + MANTEL.width / 2, `${id} along the shelf`);
  }
  inside.dispose();
});

test('a furniture build that throws leaves the rooms built and bare', () => {
  const [inside, warnings] = warned(() => build({...I, furniture: null}));
  assert.equal(inside.furnished, false); assert.equal(inside.furniture, null);
  assert.equal(warnings.length, 1); assert.equal(warnings[0][0], "The cabin's furniture could not be built; its rooms stay bare.");
  assert.ok(inside.scene.getObjectByName('walls')); assert.equal(furniture(inside.scene), undefined);
  assert.equal(inside.pieceBox('sofa'), null);
  inside.fallBack(); inside.dispose();
});

test('given up for the flat light, the furniture takes the flat materials', () => {
  const inside = build(), group = required(furniture(inside.scene), 'group');
  assert.notEqual(meshOf(group.getObjectByName('furniture-wood')).material.isMeshLambertMaterial, true);
  inside.fallBack();
  assert.ok(meshOf(group.getObjectByName('furniture-wood')).material.isMeshLambertMaterial);
  assert.ok(meshOf(group.getObjectByName('furniture-cloth')).material.isMeshLambertMaterial);
  assert.equal(meshOf(group.getObjectByName('furniture-cloth')).material.side, THREE.DoubleSide);
  inside.dispose();
});

test('the same furniture twice: two builds give identical positions', () => {
  const one = build(), two = build();
  for (const name of MESHES) {
    const a = required(furniture(one.scene), 'furniture result').getObjectByName(name), b = required(furniture(two.scene), 'furniture result').getObjectByName(name);
    assert.equal(!!a, !!b, name);
    if (a) { assert.deepEqual(meshOf(a).geometry.getAttribute('position').array, meshOf(b).geometry.getAttribute('position').array, name); assert.deepEqual(meshOf(a).geometry.getAttribute('color').array, meshOf(b).geometry.getAttribute('color').array, name); }
  }
  one.dispose(); two.dispose();
});

test('the furniture\'s light is weighed coarsely but in the right room, near the exact weights', () => {
  const inside = build(), DAY = .12, FIRE = .12;
  for (const id of ['sofa', 'bookshelf', 'boot-bench', 'umbrella-stand']) {
    const e = required(I.furniture.find(x => x.id === id), 'e'), index = I.rooms.indexOf(required(room(e.room), 'room result')), vs = MESHES.flatMap(m => vertices(inside.scene, id, m));
    assert.ok(vs.length > 20, id);
    // every seventh vertex, against the field weighed at the vertex itself
    for (let i = 0; i < vs.length; i += 7) {
      const v = vs[i], exact = inside.field.weigh(required(room(e.room), 'room result').floor, [v.a, v.d, v.z], v.n);
      assert.equal(required(v.light, 'v.light')[3], index, `${id} weighed in its own room`);
      assert.ok(Math.abs(required(v.light, 'v.light')[0] - exact.day) <= DAY, `${id} day ${required(v.light, 'v.light')[0]} against ${exact.day}`);
      assert.ok(Math.abs(required(v.light, 'v.light')[2] - exact.fire) <= FIRE, `${id} fire ${required(v.light, 'v.light')[2]} against ${exact.fire}`);
    }
  }
  inside.dispose();
});

test('the sofa\'s cushions and arm rolls take light near the exact field at every vertex', () => {
  // The coarse weighing (a 0.3 m lattice, normals rounded to half a unit) on the sofa's rounded and soft parts, where a stepped light would show:
  // every vertex of its seat and back cushions, its arm rolls and its three loose cushions within 0.1 of the field weighed at the vertex itself,
  // day and fire. Measured worst at the time of writing: day .078, fire .028 (the whole furniture's worst, on rail caps and the runner, is .29).
  // 0.1 is tighter than the 0.12 held on every seventh vertex of four pieces above, with a fifth of headroom over what was measured.
  const inside = build(), TOLERANCE = .1, e = required(I.furniture.find(x => x.id === 'sofa'), 'e'), [hx] = half('sofa'), c = Math.cos(required(e.turn, 'e.turn')), s = Math.sin(required(e.turn, 'e.turn'));
  const x = (v: {a:number; d:number; z:number}) => (v.a - required(e.at, 'e.at')[0]) * c + (v.d - required(e.at, 'e.at')[1]) * s, seat = required(KINDS.sofa.seat, 'seat');
  const sofa = vertices(inside.scene, 'sofa', 'furniture-cloth');
  const parts = {
    'arm rolls': sofa.filter(v => Math.abs(x(v)) > hx - .2 && v.z > .5 && Math.max(...v.n.map(Math.abs)) < .97),
    cushions: sofa.filter(v => Math.abs(x(v)) < hx - .2 && v.z > seat - .1 && v.z < KINDS.sofa.height - .1),
    'loose cushions': I.furniture.filter(x => x.on === 'sofa' && x.kind === 'cushion').flatMap(x => vertices(inside.scene, x.id, 'furniture-cloth'))};
  for (const [name, vs] of Object.entries(parts)) {
    assert.ok(vs.length > 20, `${name}: ${vs.length}`);
    for (const v of vs) {
      const exact = inside.field.weigh(required(room('living'), 'room result').floor, [v.a, v.d, v.z], v.n);
      assert.ok(Math.abs(required(v.light, 'v.light')[0] - exact.day) <= TOLERANCE, `${name} day ${required(v.light, 'v.light')[0]} against ${exact.day}`);
      assert.ok(Math.abs(required(v.light, 'v.light')[2] - exact.fire) <= TOLERANCE, `${name} fire ${required(v.light, 'v.light')[2]} against ${exact.fire}`);
    }
  }
  inside.dispose();
});

test('the sofa and armchairs have rounded arms: their vertices are not all on six planes', () => {
  const inside = build();
  for (const id of ['sofa', 'armchair-front', 'armchair-back']) {
    const [hx] = half(id), vs = local(inside.scene, id), oblique = (v: {n:number[]}) => Math.max(...v.n.map(Math.abs)) < .9;
    for (const side of [-1, 1]) {
      const arm = vs.filter(v => side * v.x > hx - .12 && v.z > .45);
      assert.ok(arm.filter(oblique).length >= 8, `${id}'s ${side < 0 ? 'left' : 'right'} arm is rounded: ${arm.filter(oblique).length} oblique of ${arm.length}`);
    }
    // the back's roll: its top is the piece's height, and its top quarter (within 0.05 m of that, the roll's radius being 0.075 m or more) lies
    // above the back cushions' tops and the arms. (It once took every vertex 0.3 m over the armchair's seat, the back cushions with it.)
    // Every ring of the roll is rounded there: at least two oblique vertices a ring, over at least three rings.
    const e = required(I.furniture.find(x => x.id === id), 'e'), h = KINDS[e.kind].height, back = vs.filter(v => v.y > 0 && v.z > h - .05);
    const rings = new Map();
    for (const v of back) { const k = Math.round(v.x * 100); rings.set(k, (rings.get(k) ?? 0) + (oblique(v) ? 1 : 0)); }
    const rounded = [...rings.values()].filter(n => n >= 2).length;
    assert.ok(rounded >= 3 && rounded === rings.size, `${id}'s back is rounded: ${rounded} of ${rings.size} rings (${[...rings.values()]})`);
  }
  inside.dispose();
});

test('the armchairs are not mirror images of one another', () => {
  const inside = build(), key = (vs: {x:number; y:number; z:number}[]) => vs.map(v => [v.x, v.y, v.z].map(x => Math.round(x * 200)).join()).sort();
  const one = local(inside.scene, 'armchair-front'), two = local(inside.scene, 'armchair-back');
  assert.notDeepEqual(key(one), key(two), 'not the same chair');
  assert.notDeepEqual(key(one.map(v => ({...v, x: -v.x}))), key(two), 'nor its mirror image');
  // their arms' rolls differ in size, and their seats' dents
  // (over the front half of the arm itself, clear of the seat's cushions and the back: since the cushions were cut 3 × 3 rather than 4 × 4 in
  // part 4a's task 7, a window reaching the arm's inner edge took in cushion vertices beside it)
  const [hx] = half('armchair-front'), arm = (vs: ReturnType<typeof local>) => { const top = vs.filter(v => v.x > hx - .12 && v.y < 0 && v.z > .45); return Math.max(...top.map(v => v.z)) - Math.min(...top.filter(v => v.n[2] < -.2).map(v => v.z)); };
  assert.ok(Math.abs(arm(one) - arm(two)) > .005, `arm rolls ${arm(one)} and ${arm(two)}`);
  // (the seat's top over its middle; widened from |x| < .25, y < 0 in task 7, as fewer of the coarser cushion's vertices fell in that patch)
  const seat = (vs: ReturnType<typeof local>) => vs.filter(v => Math.abs(v.x) < .3 && v.y < .1 && v.z > .4 && v.z < .6 && v.n[2] > .8).map(v => v.z);
  assert.ok(seat(one).length > 4 && seat(two).length > 4);
  assert.notDeepEqual(seat(one).map(z => Math.round(z * 500)).sort(), seat(two).map(z => Math.round(z * 500)).sort(), 'their seats dent differently');
  inside.dispose();
});

test('the stair has a newel at its foot, a rail that rises with the whole flight to its top, and a baluster a tread', () => {
  const inside = build(), R = I.stairRail, all = vertices(inside.scene, 'newel', 'furniture-wood');
  // the newel: its post's box centred on stairRail.newel, its top at newelHeight
  const post = all.filter(v => Math.hypot(v.a - R.newel[0], v.d - R.newel[1]) <= .1 && v.z > railZ(R.newel[1]) + .1);
  assert.ok(post.length > 20);
  const span = (k: 'a'|'d'|'z') => [Math.min(...post.map(v => v[k])), Math.max(...post.map(v => v[k]))];
  for (const [k, c] of [['a', R.newel[0]], ['d', R.newel[1]]] as const) assert.ok(Math.abs((span(k)[0] + span(k)[1]) / 2 - c) < .01, `newel centred at ${k} ${c}: ${span(k)}`);
  assert.ok(Math.abs(span('z')[1] - R.newelHeight) < .01, `newel top ${span('z')[1]}`);
  assert.ok(Math.min(...all.map(v => v.z)) < .01, 'the newel stands on the floor');
  // the rail: about d = 2.5 its middle is the rail's height over the flight (its rings stand where they fall, so it is read as each
  // vertex's height over the rising line there)
  const rail = railOf(inside.scene), at = rail.filter(v => Math.abs(v.d - 2.5) < .3 && Math.abs(v.z - railZ(v.d)) < .1).map(v => v.z - railZ(v.d));
  assert.ok(at.length >= 8, `${at.length} rail vertices about d 2.5`);
  const mid = (Math.min(...at) + Math.max(...at)) / 2;
  assert.ok(Math.abs(mid) <= .03 && Math.max(...at) > .01, `rail's middle ${mid} off the line`);
  assert.ok(Math.abs(Math.max(...rail.map(v => v.z)) - (railZ(I.stair.d[1]) + .03)) < .05, `the rail reaches the landing's height: ${Math.max(...rail.map(v => v.z))}`);
  assert.ok(Math.max(...all.map(v => v.d)) <= R.ends + .05, `nothing beyond the rail's end: ${Math.max(...all.map(v => v.d))}`);
  assert.ok(Math.max(...rail.map(v => v.d)) >= R.ends - .1, 'it runs to the top of the flight');
  // the balusters: well below the rail, apart from one another along d, one for each tread whose middle is below the rail's end
  const run = (I.stair.d[1] - I.stair.d[0]) / 15, below = rail.filter(v => v.z < railZ(v.d) - .15).map(v => v.d).sort((p, q) => p - q);
  let groups = below.length ? 1 : 0;
  for (let i = 1; i < below.length; i++) if (below[i] - below[i - 1] > run / 2) groups++;
  const treads = Array.from({length: 15}, (_, k) => I.stair.d[0] + (k + .5) * run).filter(d => d < R.ends).length;
  assert.equal(groups, treads, `${groups} balusters for ${treads} treads`);
  inside.dispose();
});

test('nothing of the rail stands where the stair is walked', () => {
  const inside = build(), rail = railOf(inside.scene);
  assert.ok(rail.length > 50);
  for (const v of rail) assert.ok(v.a <= I.stair.a[0] + I.stairRail.inset + .06, `rail vertex at a ${v.a}`);
  inside.dispose();
});

test('the walker cannot come within the eye\'s clearance of the rail or its balusters, in the hall or on the flight', () => {
  // (canStep only ever permits a point floorArea stands or onStair walks, so those are every point the walker can reach)
  const inside = build(), rail = railOf(inside.scene);
  assert.ok(rail.length > 50, 'the rail is drawn');
  const a = (Math.min(...rail.map(v => v.a)) + Math.max(...rail.map(v => v.a))) / 2;
  const d0 = I.stairRail.newel[1], d1 = Math.max(...rail.map(v => v.d)), off = ([p, q]: readonly number[]) => Math.hypot(p - a, q - Math.min(Math.max(q, d0), d1));
  let near = 0, seen = 0;
  for (let p = 8.9; p <= 10.4; p += .01) for (let q = 1; q <= 4.4; q += .01) {
    if (!floorArea(I, 0, [p, q]) && !onStair(I, [p, q])) continue;
    seen++; if (off([p, q]) < I.eyeClear - 1e-6) near++;
  }
  assert.ok(seen > 1000, `${seen} points sampled`);
  assert.equal(near, 0, `points within ${I.eyeClear} of the rail's line at a ${a}`);
  assert.ok(canStep(I, {floor: 0, position: [10.3, 1.2]}, [10.3, 1.55]), 'the flight is still walked from its foot');
  inside.dispose();
});

// The landing's railing: the top newel's piece (room landing), built with the upper rooms.
const landingRailOf = (scene: THREE.Object3D) => vertices(scene, 'newel-top', 'furniture-wood');
const buildAll = () => { const res = build(); res.buildRest(); return res; };

test('the landing\'s safety railing stands on the landing floor beside the stair\'s: newels, rails at the stair\'s height, balusters beside the flight\'s', () => {
  const inside = buildAll(), R = I.stairRail, G = R.gallery, all = landingRailOf(inside.scene), rise = I.floorRise;
  const edge = I.stair.a[0], ra = edge - G.out, df = I.stair.d[0] - G.out, wall = I.stair.a[1] - I.wall / 2, rail = rise + R.height;
  assert.ok(all.length > 300, `${all.length} vertices`);
  assert.ok(Math.min(...all.map(v => v.z)) >= rise - 1e-6, 'it stands on the landing floor');
  assert.ok(Math.abs(Math.max(...all.map(v => v.z)) - (rise + R.newelHeight)) < .01, 'its newels are the stair newel\'s height');
  // the newels: the top one where the blueprint puts it, the corner one where the two runs' lines meet
  const newel = (c: readonly number[]) => all.filter(v => Math.hypot(v.a - c[0], v.d - c[1]) <= .1 && v.z > rail + .1);
  for (const c of [R.top, [ra, df]]) {
    const post = newel(c), span = (k: 'a'|'d'|'z') => [Math.min(...post.map(v => v[k])), Math.max(...post.map(v => v[k]))];
    assert.ok(post.length > 20, `a newel at ${c}`);
    for (const [k, x] of [['a', c[0]], ['d', c[1]]] as const) assert.ok(Math.abs((span(k)[0] + span(k)[1]) / 2 - x) < .01, `newel at ${c} centred at ${k}: ${span(k)}`);
  }
  // the top newel takes both rails: the stair's, rising inside the well, ends in its block, and the landing's runs into it beside it
  const blockR = Math.max(...all.filter(v => Math.hypot(v.a - R.top[0], v.d - R.top[1]) <= .1 && Math.abs(v.z - rail) < .09).map(v => Math.hypot(v.a - R.top[0], v.d - R.top[1])));
  const stairEnd = vertices(inside.scene, 'newel', 'furniture-wood').filter(v => v.d > I.stair.d[1] && Math.abs(v.z - rail) < .08);
  assert.ok(stairEnd.length >= 6, 'the stair\'s handrail reaches the top newel');
  for (const v of stairEnd) assert.ok(Math.hypot(v.a - R.top[0], v.d - R.top[1]) <= blockR + 1e-6, `the stair's rail end (${v.a}, ${v.d}) is inside the top newel's block (${blockR})`);
  // the rails: level at the stair's rail height along the west edge, from the corner to the top newel, and along the front to the wall
  const level = all.filter(v => Math.abs(v.z - rail) < .026);
  const west = level.filter(v => Math.abs(v.a - ra) < .03 && v.d > df + .1 && v.d < R.top[1] - .1), front = level.filter(v => Math.abs(v.d - df) < .03 && v.a > ra + .1);
  assert.ok(west.length > 20 && front.length > 20, `rail vertices: west ${west.length}, front ${front.length}`);
  assert.ok(Math.abs(Math.max(...front.map(v => v.a)) - wall) <= .02, 'the front rail runs into the east wall');
  // the shoe boards: front butts into the landing east-wall baseboard (no coplanar overlap at d = stair.d[0]), and the top newel's foot hides the west shoe's end
  const frontShoe = all.filter(v => v.z <= rise + G.shoe.height + 1e-6 && v.d <= I.stair.d[0] + 1e-6 && v.a > edge + .1);
  assert.ok(frontShoe.length > 0 && Math.max(...frontShoe.map(v => v.a)) <= wall - TRIM.depth + 1e-6, 'front shoe board stops flush against east-wall baseboard');
  const topFoot = all.filter(v => v.z >= rise + G.shoe.height + .01 && v.z <= rise + .12 + 1e-6 && Math.hypot(v.a - R.top[0], v.d - R.top[1]) <= .1);
  assert.ok(Math.min(...topFoot.map(v => v.a)) < edge - G.shoe.width, 'top newel foot encloses the west shoe board end');
  // the balusters: those on the west stand at the flight's own depths, beside the flight's
  const run = (I.stair.d[1] - I.stair.d[0]) / 15, under = all.filter(v => Math.abs(v.a - ra) < .025 && v.z > rise + G.shoe.height + .02 && v.z < rail - .1 && v.d - df > .15 && R.top[1] - v.d > .15);
  const found = new Set(under.map(v => Math.round((v.d - I.stair.d[0] - run / 2) / run)));
  assert.ok(found.size >= 13, `${found.size} balusters on the west run`);
  for (const v of under) assert.ok(Math.abs((v.d - I.stair.d[0]) / run - Math.floor((v.d - I.stair.d[0]) / run) - .5) < .12, `baluster vertex at d ${v.d} beside a tread's middle`);
  inside.dispose();
});

test('the landing\'s safety railing stays out of the stairwell, and the stair\'s railing stays in it: the two never cross', () => {
  const inside = buildAll(), R = I.stairRail, all = landingRailOf(inside.scene), [d0, d1] = I.stair.d, edge = I.stair.a[0];
  const inWell = (v: {a:number; d:number; z:number}) => v.a > edge + 1e-6 && v.d > d0 + 1e-6 && v.d < d1;
  // every part but the newels' turnings (the top newel stands at the head of the flight, the corner one's foot on the corner) is on the floor's side
  const newels = [R.top, [edge - R.gallery.out, d0 - R.gallery.out]], nearNewel = (v: {a:number; d:number; z:number}) => newels.some(c => Math.hypot(v.a - c[0], v.d - c[1]) <= .09);
  const out = all.filter(v => !nearNewel(v) && inWell(v));
  assert.equal(out.length, 0, `landing railing vertices inside the stairwell: ${out.slice(0, 3).map(v => `(${v.a.toFixed(3)}, ${v.d.toFixed(3)}, ${v.z.toFixed(3)})`)}`);
  // the stair's rail and balusters (less its foot newel) stay inside the well's open side, clear of the landing's railing
  const stair = railOf(inside.scene).filter(v => v.d < R.top[1] - .09);
  for (const v of stair) assert.ok(v.a > edge + .03, `stair railing vertex at a ${v.a} reaches the well's edge`);
  inside.dispose();
});

test('the landing\'s railing stands clear of the walker and is a solid newel only at its top corner', () => {
  const inside = buildAll(), R = I.stairRail, rise = I.floorRise, all = landingRailOf(inside.scene);
  // on the landing the walker keeps the eye's clearance from the rail's line, balusters and newels (the shoe board lies on the floor)
  const post = all.filter(v => v.z > rise + R.gallery.shoe.height + .01);
  let seen = 0, tooNear = 0;
  for (let p = 8.9; p <= 11; p += .02) for (let q = .8; q <= 6.4; q += .02) {
    if (!floorArea(I, 1, [p, q])) continue;
    seen++;
    if (post.some(v => Math.hypot(v.a - p, v.d - q) < I.eyeClear - 1e-6)) tooNear++;
  }
  assert.ok(seen > 1000, `${seen} points sampled`);
  assert.equal(tooNear, 0, 'no standable landing point within the eye\'s clearance of the railing');
  assert.equal(I.obstacles.filter(o => o.floor === 1 && o.a[0] < R.top[0] && o.a[1] > R.top[0] && o.d[0] < R.top[1] && o.d[1] > R.top[1]).length, 1, 'the top newel is an obstacle');
  inside.dispose();
});

test('the newels\' turned profiles only ever rise (no fold in the neck where the landing\'s block meets its cap)', () => {
  const R = I.stairRail, rise = I.floorRise, along = (d: number) => R.height + rise * (d - I.stair.d[0]) / (I.stair.d[1] - I.stair.d[0]);
  for (const [name, [base, foot, top]] of [['stair newel', [0, along(R.newel[1]), R.newelHeight]], ['landing posts', [rise, rise + R.height, rise + R.newelHeight]]] as const) {
    for (const p of [newelProfile(base, foot, top), newelProfile(base, foot, top, .086)]) {
      assert.ok(p.length >= 12 && p[0][1] === base && required(p.at(-1), 'at result')[1] === top, `${name}: ${p.length} points from base to top`);
      for (let k = 1; k < p.length; k++) assert.ok(p[k][1] >= p[k - 1][1], `${name}: point ${k} at ${p[k][1]} under the one before`);
    }
  }
});

test('the stair mesh no longer holds the landing\'s boards: nothing of it stands over the stair but the skirting\'s top', () => {
  const inside = build(), p = meshOf(inside.scene.getObjectByName('stair')).geometry.getAttribute('position');
  let top = 0;
  for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i));
  assert.ok(top <= I.floorRise + TRIM.height + 1e-6, `stair mesh reaches ${top}`);
  inside.dispose();
});

test('the stair\'s skirting board lies on the east wall, rakes with the flight and meets the landing\'s baseboard', () => {
  const S = required(stairSkirt(I, 15), 'S'), half = I.wall / 2, rise = I.floorRise, [d0, d1] = I.stair.d;
  assert.ok(Math.abs(S.wallOff - (I.stair.a[1] - half)) < 1e-9 && S.outwardSign === -1);
  assert.ok(Math.abs(S.bottom(d0)) < 1e-9 && Math.abs(S.bottom(d1) - rise) < 1e-9, 'its lower edge runs from the foot to the landing floor');
  assert.ok(Math.abs(S.top(d1) - (rise + TRIM.height)) < 1e-9, 'it ends at the landing baseboard\'s height');
  for (let d = d0; d <= d1 + 1e-9; d += .05) {
    const body = S.top(d) - S.bottom(d);
    assert.ok(body >= TRIM.height - 1e-9 && body <= rise / 15 + SKIRT.over + 1e-9, `body ${body} at d ${d}`);
    assert.ok(S.top(d) <= rise + TRIM.height + 1e-9, 'never above the landing baseboard\'s height');
  }
  // every tread's nosing is covered: the skirt's top is above the line through the nosings (z = (k + 1) lift at d0 + k run)
  for (let k = 0; k < 15; k++) assert.ok(S.top(d0 + k * (d1 - d0) / 15) >= (k + 1) * rise / 15 - 1e-9, `nosing ${k}`);
  const inside = build(), pos = meshOf(inside.scene.getObjectByName('stair')).geometry.getAttribute('position');
  const face = [];
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - (S.wallOff - TRIM.depth)) < 1e-6) face.push({d: -pos.getZ(i), z: pos.getY(i)});
  assert.ok(face.length > 20, `${face.length} skirting vertices on the wall`);
  for (const v of face) assert.ok(v.d >= d0 - 1e-6 && v.d <= d1 + 1e-6 && v.z >= S.bottom(v.d) - 1e-6 && v.z <= S.top(v.d) + 1e-6, `skirt vertex (${v.d}, ${v.z}) between its edges`);
  assert.equal(stairSkirt({...I, stair: null}), null);
  inside.dispose();
});

test('with no stone in the art, the jug and candlesticks are still drawn on porcelain and metal', () => {
  const art = stubArt(); delete art.surfaces.stone;
  const inside = buildInterior(THREE, {interior: I, art, openings});
  const porc = required(furniture(inside.scene), 'furniture result').getObjectByName('furniture-porcelain'), metal = required(furniture(inside.scene), 'furniture result').getObjectByName('furniture-metal');
  assert.ok(porc && metal, 'porcelain and metal meshes');
  assert.ok(vertices(inside.scene, 'jug', 'furniture-porcelain').length > 20, 'jug on porcelain');
  for (const id of ['candlestick-1', 'candlestick-2']) {
    assert.ok(vertices(inside.scene, id, 'furniture-metal').length > 20, `${id} brass stem`);
    assert.ok(vertices(inside.scene, id, 'furniture-porcelain').length > 10, `${id} wax candle`);
  }
  assert.equal(meshOf(porc).material.map ?? null, null);
  inside.fallBack(); assert.ok(meshOf(porc).material.isMeshLambertMaterial && meshOf(metal).material.isMeshLambertMaterial);
  inside.dispose();
  const plain = build(), withMap = required(required(furniture(plain.scene), 'furniture result').getObjectByName('furniture-porcelain'), 'withMap');
  assert.ok(meshOf(withMap).material.map, 'with fallback stone art, porcelain still has a map');
  plain.dispose();
});

test('sculpted pieces carry light: no vertex of any lit furniture mesh has an all-zero light weight', () => {
  const inside = build();
  for (const child of required(furniture(inside.scene), 'furniture result').children) {
    if (child.name === 'shades' || child.name === 'grounding') continue;
    const l = meshOf(child).geometry.getAttribute('light');
    assert.ok(l, child.name);
    for (let i = 0; i < l.count; i++) assert.ok(l.getX(i) + l.getY(i) + l.getZ(i) > 0, `${child.name} vertex ${i}`);
  }
  inside.dispose();
});

test('counts are reported', () => {
  const inside = build();
  assert.ok(required(inside.furniture, 'inside.furniture').vertices > 0);
  assert.equal(required(inside.furniture, 'inside.furniture').meshes, required(furniture(inside.scene), 'furniture result').children.length);
  assert.ok(required(inside.furniture, 'inside.furniture').meshes >= 5 && required(inside.furniture, 'inside.furniture').meshes <= MESHES.length);
  inside.dispose();
});

// ── grounding and the lamps' shades ──
const living = I.rooms.findIndex(r => r.id === 'living');
// The frame's dials as buildInterior's setLight reads them: a mid-day-ish light, the night fill, the living room's lamp at `level` and `others` for every other room.
const dialsAt = (level: number, others: number = 0) => ({day: [.6, .55, .45], fill: [.042, .054, .091], fire: 0, lamps: I.rooms.map((_, i) => i === living ? level : others)});
const shadeColour = (inside: ReturnType<typeof buildInterior>, dials: Parameters<ReturnType<typeof buildInterior>['setLight']>[0]) => {
  inside.setLight(dials);
  const c = meshWith(required(furniture(inside.scene), 'furniture result').getObjectByName('shades'), THREE.MeshBasicMaterial).material.color;
  return [c.r, c.g, c.b];
};
const SOLID = I.furniture.filter(e => !laterRooms.has(e.room) && KINDS[e.kind].standing === 'solid');
// A piece's patch: its vertices as {a, d, z, alpha}.
const patch = (scene: THREE.Object3D, id: string) => {
  const grp = required(groundGroupFor(scene, id), 'grp');
  const range = grp.userData.grounding.get(id), g = meshOf(grp.getObjectByName('grounding')).geometry, p = g.getAttribute('position'), c = g.getAttribute('color'), out = [];
  for (let i = range.first; i < range.first + range.count; i++) out.push({a: p.getX(i), d: -p.getZ(i), z: p.getY(i), alpha: c.getW(i)});
  return out;
};

test('furniture polygons skip collapsed faces and retain winding, normals and per-point tints', () => {
  const kit = createKit(THREE, {lit: (g: THREE.BufferGeometry) => g});
  const colours = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1]];
  const [g] = kit.soup(kit.placed({at: [0, 0]}), ({poly}) => {
    const pts = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]];
    poly(pts, [[0, 0, 0]], colours);
    poly(pts, [[0, 1, 2], [0, 2, 2], [0, 3, 2]], colours, {nHint: [0, 0, 1]});
    poly(pts, [[0, 1, 2]], [1, 0, 0], {nHint: [0, 0, -1]});
  });
  assert.deepEqual([...required(g.index, 'g.index').array], [0, 1, 2, 0, 2, 3, 4, 6, 5]);
  assert.deepEqual([...g.attributes.color.array.slice(0, 12)], colours.flat());
  for (let i = 0; i < 8; i++) assert.equal(g.attributes.normal.getY(i), i < 4 ? 1 : -1);
  g.dispose();
});

test('a roll\'s far end cap takes the end colour as the near one does', () => {
  const kit = createKit(THREE, {face: () => { throw new Error('no face'); }, lit: (g: THREE.BufferGeometry) => g});
  const sides = 6, [g] = kit.roll(kit.placed({at: [0, 0], turn: 0, lift: 0, room: 'living'}), [0, 0, 0], [0, 0, 1.3], .05, () => [0, 0, 1], {sides, ends: () => [1, 0, 0]});
  const c = g.getAttribute('color'); let ends = 0;
  for (let i = 0; i < c.count; i++) if (c.getX(i) === 1) { ends++; assert.deepEqual([c.getX(i), c.getY(i), c.getZ(i)], [1, 0, 0], `vertex ${i} is wholly the end colour`); }
  assert.equal(ends, 4 * (sides + 1), 'two rings a cap, both caps');
  // every vertex off the ends is body colour
  for (let i = 0; i < c.count; i++) if (c.getX(i) !== 1) assert.deepEqual([c.getX(i), c.getY(i), c.getZ(i)], [0, 0, 1]);
});

test('every solid piece has a patch on the floor beneath it, darkest under it and nothing at its rim', () => {
  const inside = build();
  assert.equal(GROUND.reach, .22); assert.equal(GROUND.dark, .42);
  for (const e of SOLID) {
    const p = patch(inside.scene, e.id), dark = p.filter(v => v.alpha > 0), rim = p.filter(v => v.alpha === 0);
    assert.ok(p.length > 0, `${e.id} has a patch`);
    assert.ok(dark.length > 0 && rim.length > 0, e.id);
    for (const v of dark) assert.ok(Math.abs(v.alpha - GROUND.dark) < 1e-6, `${e.id} dark ${v.alpha}`);
    // the dark vertices lie within the piece's reach of its footprint, the rim vertices are the outermost
    const f = required(footprint(e), 'f'), cx = mean(f.a), cy = mean(f.d);
    const far = (v: {a:number; d:number}) => Math.hypot(v.a - cx, v.d - cy);
    assert.ok(Math.max(...dark.map(far)) < Math.min(...rim.map(far)) + 1e-6, `${e.id}: the dark lies inside the rim`);
  }
  const mat = meshOf(required(furniture(inside.scene), 'furniture result').getObjectByName('grounding')).material;
  assert.ok(mat.isMeshBasicMaterial && mat.vertexColors && mat.transparent && !mat.depthWrite && mat.polygonOffset && mat.polygonOffsetFactor === -1);
  // drawn with the rooms, blended over the floor without writing depth, so nothing behind it is hidden and it never reaches the overlay
  const ground = required(furniture(inside.scene), 'furniture result').getObjectByName('grounding');
  let inScene = false; inside.scene.traverse(o => { if (o === ground) inScene = true; });
  let inOverlay = false; inside.overlay.traverse(o => { if (o === ground) inOverlay = true; });
  assert.ok(inScene && !inOverlay, 'in the rooms\' scene, not the overlay');
  inside.dispose();
});

test('the grounding lies just above the floor and inside the piece\'s room', () => {
  const inside = build(), rugs = I.furniture.filter(e => KINDS[e.kind].standing === 'walk-over');
  for (const e of SOLID) {
    const r = required(room(e.room), 'r'), floor = r.floor * I.floorRise, wall = I.wall / 2;
    // a piece standing on a rug has its patch just over the rug's top instead
    const base = rugs.filter(g => g.room === e.room).map(g => inside.pieceBox(g.id)).filter(b => b && b.a[0] <= required(e.at, 'e.at')[0] && required(e.at, 'e.at')[0] <= b.a[1] && b.d[0] <= required(e.at, 'e.at')[1] && required(e.at, 'e.at')[1] <= b.d[1]).reduce((t, b) => Math.max(t, required(b, 'b').z[1]), floor);
    for (const v of patch(inside.scene, e.id)) {
      assert.ok(v.z - base >= .002 - 1e-6 && v.z - base <= .006 + 1e-6, `${e.id} z ${v.z - base} over ${base}`);
      assert.ok(v.a >= r.a[0] + wall - 1e-6 && v.a <= r.a[1] - wall + 1e-6 && v.d >= r.d[0] + wall - 1e-6 && v.d <= r.d[1] - wall + 1e-6, `${e.id} (${v.a}, ${v.d}) is inside ${r.id}`);
    }
  }
  // pieces that stand on no rug lie over the floor itself
  for (const id of ['sofa', 'armchair-front', 'bookshelf']) for (const v of patch(inside.scene, id)) assert.ok(v.z <= required(room('living'), 'room result').floor * I.floorRise + .006 + 1e-6, id);
  inside.dispose();
});

test('the patch turns with a turned piece', () => {
  const inside = build(), e = required(I.furniture.find(x => x.id === 'armchair-front'), 'e'), [w, h] = KINDS.armchair.size, k = GROUND.reach;
  const p = patch(inside.scene, e.id), dark = p.filter(v => v.alpha > 0), c = Math.cos(required(e.turn, 'e.turn')), s = Math.sin(required(e.turn, 'e.turn'));
  assert.equal(dark.length, 4);
  // the inner cell is the footprint drawn in by .05 (corners() turned and shrunk), not the square-on bound
  const want = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const x = u * (w / 2 - .05), y = v * (h / 2 - .05); return [required(e.at, 'e.at')[0] + x * c - y * s, required(e.at, 'e.at')[1] + x * s + y * c]; });
  for (const [a, d] of want) assert.ok(dark.some(v => Math.hypot(v.a - a, v.d - d) < 1e-4), `inner corner ${a}, ${d}`);
  const pts = required(corners(e), 'pts'), bound = required(footprint(e), 'bound');
  assert.ok(pts.some(([a]) => a < bound.a[1] - .05 && a > bound.a[0] + .05), 'the chair is turned, so its corners are not the bound\'s');
  assert.ok(Math.max(...p.map(v => Math.hypot(v.a - required(e.at, 'e.at')[0], v.d - required(e.at, 'e.at')[1]))) <= Math.hypot(w / 2 + k, h / 2 + k) + 1e-4);
  inside.dispose();
});

test('the newel and the standing lamp take a small round patch', () => {
  const inside = build();
  for (const id of ['newel', 'standing-lamp']) {
    const e = required(I.furniture.find(x => x.id === id), 'e'), p = patch(inside.scene, id), far = Math.max(...p.map(v => Math.hypot(v.a - required(e.at, 'e.at')[0], v.d - required(e.at, 'e.at')[1])));
    assert.ok(far > .15 && far <= GROUND.disc + 1e-4, `${id} reaches ${far}`);
    assert.ok(p.some(v => Math.abs(v.alpha - GROUND.dark) < 1e-6) && p.some(v => v.alpha === 0));
  }
  inside.dispose();
});

test('the grounding patches face up', () => {
  const inside = build(), g = meshOf(required(furniture(inside.scene), 'furniture result').getObjectByName('grounding')).geometry, p = g.getAttribute('position'), idx = required(g.index, 'g.index').array;
  for (let t = 0; t < idx.length; t += 3) {
    const [A, B, C] = [0, 1, 2].map(k => [p.getX(idx[t + k]), p.getY(idx[t + k]), p.getZ(idx[t + k])]);
    const ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    assert.ok(ny >= -1e-12, `triangle ${t / 3} faces up`);
  }
  inside.dispose();
});

test('the shades are pale with the lamp out and warm with it lit, by the living room\'s dial alone', () => {
  const inside = build(), out = shadeColour(inside, dialsAt(0)), lit = shadeColour(inside, dialsAt(1));
  assert.ok(out[0] / out[2] < 1.4, `out r/b ${out[0] / out[2]}`);
  assert.ok(lit[0] / lit[2] > 2, `lit r/b ${lit[0] / lit[2]}`);
  assert.deepEqual(lit.map(v => +v.toFixed(6)), SHADE_WARM.map(v => +v.toFixed(6)), 'fully lit is the warm colour');
  assert.deepEqual(shadeColour(inside, dialsAt(0, 1)), out, 'another room\'s lamp changes nothing');
  assert.deepEqual(shadeColour(inside, dialsAt(1, 1)), lit);
  // pale is the pale tint times the room's light, so more day makes it brighter
  const brighter = shadeColour(inside, {...dialsAt(0), day: [1.2, 1.1, .9]});
  assert.ok(brighter[0] > out[0] && SHADE_PALE.every(v => v > 0));
  inside.dispose();
});

test('the shade never jumps: its colour at level .5 lies between its colours at 0 and 1', () => {
  const inside = build(), a = shadeColour(inside, dialsAt(0)), m = shadeColour(inside, dialsAt(.5)), b = shadeColour(inside, dialsAt(1));
  for (let c = 0; c < 3; c++) assert.ok(m[c] >= Math.min(a[c], b[c]) - 1e-9 && m[c] <= Math.max(a[c], b[c]) + 1e-9, `channel ${c}: ${a[c]} ${m[c]} ${b[c]}`);
  // and it steps smoothly: a small change of level is a small change of colour
  const near = shadeColour(inside, dialsAt(.51));
  for (let c = 0; c < 3; c++) assert.ok(Math.abs(near[c] - m[c]) < .05 * Math.abs(b[c] - a[c]) + 1e-6);
  // an unreadable dial never throws nor gives a colour that is not finite
  for (const bad of [{...dialsAt(0), lamps: [NaN, undefined, Infinity]}, {...dialsAt(1), fire: NaN, day: [NaN, 1, 1]}]) assert.ok(shadeColour(inside, bad).every(Number.isFinite));
  inside.dispose();
});

test('the shades are their own mesh, drawn double-sided, the lamps\' shades and nothing else', () => {
  const inside = build(), group = required(furniture(inside.scene), 'group'), shades = group.getObjectByName('shades');
  assert.ok(shades && meshOf(shades).material.isMeshBasicMaterial && meshOf(shades).material.side === THREE.DoubleSide);
  for (const id of ['standing-lamp', 'table-lamp']) {
    assert.ok(vertices(inside.scene, id, 'shades').length > 0, `${id} has a shade`);
    assert.equal(vertices(inside.scene, id, 'furniture-cloth').length, 0, `${id} has none in the cloth`);
  }
  assert.equal(group.userData.pieces.get('sofa')?.some((r: MeshRange) => r.mesh === 'shades'), false);
  inside.dispose();
});

test('given up for the flat light with the lamp lit: furniture drawn, shades still warm, grounding in place, nothing thrown', () => {
  const inside = build(), group = required(furniture(inside.scene), 'group'), ground = required(group.getObjectByName('grounding'), 'ground'), material = meshOf(ground).material, count = meshOf(ground).geometry.getAttribute('position').count;
  inside.fallBack();
  const lit = shadeColour(inside, dialsAt(1));
  assert.ok(lit[0] / lit[2] > 2, 'still warm');
  assert.equal(meshOf(group.getObjectByName('grounding')).material, material); assert.equal(meshOf(group.getObjectByName('grounding')).geometry.getAttribute('position').count, count);
  assert.ok(meshOf(group.getObjectByName('furniture-wood')).material.isMeshLambertMaterial);
  assert.ok(meshOf(group.getObjectByName('shades')).material.isMeshBasicMaterial);
  assert.ok(shadeColour(inside, dialsAt(0))[0] / shadeColour(inside, dialsAt(0))[2] < 1.4);
  inside.dispose();
});

const studyIdx = I.rooms.findIndex(r => r.id === 'study');
const dialsFor = (levels: Record<string, number> = {}) => ({
  day: [.6, .55, .45], fill: [.042, .054, .091], fire: 0,
  lamps: I.rooms.map(r => levels[r.id] ?? 0),
});
const studyLampBlueprint = () => {
  const c = {...structuredClone(withoutRooms(I, allQueued()))};
  c.furnishLater = ['study'];
  c.furniture.push(
    {id: 'test-study-table', kind: 'side-table', room: 'study', at: [16.1, .5], turn: 0},
    {id: 'test-study-lamp', kind: 'table-lamp', room: 'study', on: 'test-study-table'},
  );
  c.obstacles = obstaclesOf(c);
  return c;
};
const groupShadeColour = (inside: ReturnType<typeof buildInterior>, groupName: string, dials: Partial<ReturnType<typeof dialsFor>>) => {
  inside.setLight(dials);
  const c = meshWith(required(inside.scene.getObjectByName(groupName), groupName).getObjectByName('shades'), THREE.MeshBasicMaterial).material.color;
  return [c.r, c.g, c.b];
};

test('a study lamp\'s shade follows the study\'s lamp, not the living room\'s', () => {
  const inside = build(studyLampBlueprint());
  inside.buildRest();
  const studyLit = groupShadeColour(inside, 'furniture-study', dialsFor({study: 1, living: 0}));
  assert.deepEqual(studyLit.map(v => +v.toFixed(6)), SHADE_WARM.map(v => +v.toFixed(6)), 'study shade is warm when study lamp is lit');
  const studyOut = groupShadeColour(inside, 'furniture-study', dialsFor({study: 0, living: 1}));
  assert.ok(studyOut[0] / studyOut[2] < 1.4, `study shade stays pale when only living lamp is lit: ${studyOut}`);
  assert.notDeepEqual(studyOut.map(v => +v.toFixed(4)), SHADE_WARM.map(v => +v.toFixed(4)));
  const studyOutNone = groupShadeColour(inside, 'furniture-study', dialsFor({study: 0, living: 0}));
  assert.deepEqual(studyOut, studyOutNone, 'living room lamp changes nothing on the study shade');
  // the living room's shades still follow the living room's lamp
  const livingLit = groupShadeColour(inside, 'furniture', dialsFor({study: 0, living: 1}));
  assert.deepEqual(livingLit.map(v => +v.toFixed(6)), SHADE_WARM.map(v => +v.toFixed(6)));
  const livingOut = groupShadeColour(inside, 'furniture', dialsFor({study: 1, living: 0}));
  assert.ok(livingOut[0] / livingOut[2] < 1.4);
  inside.dispose();
});

test('a missing or non-finite lamp level leaves the shade pale and finite, and after fallBack a later set still colours its shades', () => {
  const inside = build(studyLampBlueprint());
  inside.fallBack();
  inside.buildRest();
  const pale = groupShadeColour(inside, 'furniture-study', dialsFor({study: 0}));
  const missingLamps = groupShadeColour(inside, 'furniture-study', {day: [.6, .55, .45], fill: [.042, .054, .091], fire: 0});
  assert.deepEqual(missingLamps, pale, 'missing lamps keeps the pale colour');
  const nanLamps = groupShadeColour(inside, 'furniture-study', {day: [.6, .55, .45], fill: [.042, .054, .091], fire: 0, lamps: I.rooms.map(() => NaN)});
  assert.deepEqual(nanLamps, pale, 'NaN lamps keeps the pale colour');
  const empty = groupShadeColour(inside, 'furniture-study', {});
  assert.ok(empty.every(Number.isFinite), 'empty dials give finite channels');
  const warmAfterFallback = groupShadeColour(inside, 'furniture-study', dialsFor({study: 1}));
  assert.deepEqual(warmAfterFallback.map(v => +v.toFixed(6)), SHADE_WARM.map(v => +v.toFixed(6)), 'after fallBack a later set still warms its shade');
  assert.ok(studyIdx >= 0);
  inside.dispose();
});

test('shades in two rooms are refused', () => {
  const c = {...structuredClone(withoutRooms(I, allQueued()))};
  c.furniture.push(
    {id: 'two-study-table', kind: 'side-table', room: 'study', at: [16.1, .5], turn: 0},
    {id: 'two-study-lamp', kind: 'table-lamp', room: 'study', on: 'two-study-table'},
    {id: 'two-master-table', kind: 'side-table', room: 'master', at: [13.4, 11.65], turn: 0},
    {id: 'two-master-lamp', kind: 'table-lamp', room: 'master', on: 'two-master-table'},
  );
  c.obstacles = obstaclesOf(c);
  const inside = build();
  const mat = meshOf(inside.scene.getObjectByName('floors')).material;
  const leafed = meshOf(required(furniture(inside.scene), 'furniture result').getObjectByName('furniture-cloth')).material;
  const dummyFace = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    return g;
  };
  assert.throws(() => buildFurniture(THREE, {
    interior: c, art: stubArt(), light: null, flat: null, face: dummyFace, lit: (g: THREE.BufferGeometry) => g,
    tint: (base: readonly number[]) => () => [...base], materials: {surface: mat, leafed}, treads: 15,
    only: new Set(['study', 'master']), name: 'two',
    weightsAt: () => ({day: .5, lamp: 0, fire: 0, room: -1, spill: 0, spillRoom: -1}),
  }), /shades in two rooms/);
  inside.dispose();
});

test('no light source and nothing new in the overlay', () => {
  const inside = build(), bare = build({...I, furniture: [], obstacles: I.breasts});
  let lights = 0; inside.scene.traverse(o => { if (o instanceof THREE.Light && !(o instanceof THREE.HemisphereLight)) lights++; });
  assert.equal(lights, 0);
  assert.equal(inside.overlay.children.length, bare.overlay.children.length);
  let found = 0; inside.overlay.traverse(o => { if (o.name === 'shades' || o.name === 'grounding') found++; });
  assert.equal(found, 0);
  inside.dispose(); bare.dispose();
});

test('a blueprint with no furniture reports it is not furnished and draws no furniture', () => {
  const inside = build(bareInterior(I));
  assert.equal(inside.furnished, false);
  let vertices = 0;
  inside.scene.traverse(o => { if (o.name?.startsWith('furniture') && o instanceof THREE.Mesh) vertices += meshOf(o).geometry.getAttribute('position')?.count ?? 0; });
  assert.equal(vertices, 0);
});

test('a rug in another room over the same plan position does not lift a piece\'s patch', () => {
  const rug = required(I.furniture.find(e => e.id === 'hearth-rug'), 'rug');
  const onRug = SOLID.filter(e => e.room === rug.room && Math.abs(required(e.at, 'e.at')[0] - required(rug.at, 'rug.at')[0]) <= 1 && Math.abs(required(e.at, 'e.at')[1] - required(rug.at, 'rug.at')[1]) <= .8);
  assert.ok(onRug.length, 'some piece stands on the hearth rug');
  const floor = required(room(rug.room), 'room result').floor * I.floorRise, lowest = (scene: THREE.Object3D, id: string) => Math.min(...patch(scene, id).map(v => v.z));
  const lifted = build();
  const other = structuredClone(I); required(other.furniture.find(e => e.id === 'hearth-rug'), 'furniture entry').room = 'hall';
  const moved = build(other);
  let lifts = 0;
  for (const e of onRug) {
    if (lowest(lifted.scene, e.id) > floor + .006 + 1e-6) lifts++;
    assert.ok(lowest(moved.scene, e.id) <= floor + .006 + 1e-6, `${e.id}'s patch lies over the floor when the rug is in another room`);
  }
  assert.ok(lifts > 0, 'on its own room\'s rug a patch is lifted');
  lifted.dispose(); moved.dispose();
});

// ── furniture built by room, from a queue ──
const queuedBlueprint = () => {
  const c = {...structuredClone(withoutRooms(I, allQueued()))};
  c.furnishLater = ['kitchen', 'dining'];
  c.furniture.push(
    {id: 'q-kitchen-chair', kind: 'chair', room: 'kitchen', at: [4.75, 8.5], turn: 0},
    {id: 'q-dining-chair', kind: 'chair', room: 'dining', at: [9, 8.3], turn: 0},
  );
  c.obstacles = obstaclesOf(c);
  return c;
};
const stubChair: (...args: [Parameters<Recipe>[0], Parameters<Recipe>[1], Parameters<Recipe>[2]]) => ReturnType<Recipe> = (kit, e, pal) => ({wood: kit.box(kit.placed(e), [-.2, .2], [-.2, .2], [0, .8], pal.oak(0))});
const buildQueued = (recipes = {...RECIPES, chair: stubChair}, interior = queuedBlueprint()) =>
  buildInterior(THREE, {interior, art: stubArt(), openings, recipes});

test('the first build draws only the rooms not queued; the queue is the blueprint\'s, in order', () => {
  const inside = buildQueued();
  assert.ok(inside.pieceBox('sofa'));
  assert.equal(inside.pieceBox('q-kitchen-chair'), null);
  assert.equal(inside.pieceBox('q-dining-chair'), null);
  assert.deepEqual(inside.pending, ['kitchen', 'dining']);
  assert.deepEqual([...inside.furnishedRooms].sort(), ['hall', 'living']);
  inside.dispose();
});

test('buildNext builds one room and returns its id; buildRest empties the queue', () => {
  const inside = buildQueued();
  assert.equal(inside.buildNext(), 'kitchen');
  assert.ok(inside.pieceBox('q-kitchen-chair'));
  assert.equal(inside.pieceBox('q-dining-chair'), null);
  assert.deepEqual(inside.pending, ['dining']);
  assert.deepEqual([...inside.furnishedRooms].sort(), ['hall', 'kitchen', 'living']);
  inside.buildRest();
  assert.ok(inside.pieceBox('q-dining-chair'));
  assert.deepEqual(inside.pending, []);
  assert.equal(inside.buildNext(), null);
  assert.deepEqual([...inside.furnishedRooms].sort(), ['dining', 'hall', 'kitchen', 'living']);
  inside.dispose();
});

test('a queued set has at most four meshes without lamps (five with lamps) and reports its own counts and time', () => {
  const inside = buildQueued();
  inside.buildRest();
  assert.equal(required(inside.furniture, 'inside.furniture').sets.length, 3);
  assert.deepEqual(required(inside.furniture, 'inside.furniture').sets[1].rooms, ['kitchen']);
  assert.deepEqual(required(inside.furniture, 'inside.furniture').sets[2].rooms, ['dining']);
  for (const s of required(inside.furniture, 'inside.furniture').sets.slice(1)) {
    const grp = inside.scene.getObjectByName(`furniture-${s.rooms[0]}`);
    const limit = grp?.getObjectByName('shades') ? 5 : 4;
    assert.ok(s.meshes >= 1 && s.meshes <= limit, `${s.rooms}: ${s.meshes} meshes (limit ${limit})`);
    assert.ok(s.vertices > 0 && Number.isFinite(s.ms) && s.ms >= 0, `${s.rooms}: ${s.vertices}v ${s.ms}ms`);
  }
  assert.equal(required(inside.furniture, 'inside.furniture').vertices, required(inside.furniture, 'inside.furniture').sets.reduce((t, s) => t + s.vertices, 0));
  assert.equal(required(inside.furniture, 'inside.furniture').meshes, required(inside.furniture, 'inside.furniture').sets.reduce((t, s) => t + s.meshes, 0));
  inside.dispose();
});

test('a queued room whose recipe throws leaves the rest built, warns once and names its pieces in skipped', () => {
  const [inside, warnings] = warned(() => {
    const res = buildQueued({...RECIPES, chair: (kit, e, pal) => {
      if (e.room === 'kitchen') throw new Error('broken kitchen chair');
      return stubChair(kit, e, pal);
    }});
    res.buildRest();
    return res;
  });
  assert.equal(warnings.length, 1);
  assert.ok(inside.skipped.includes('q-kitchen-chair'));
  assert.equal(inside.pieceBox('q-kitchen-chair'), null);
  assert.equal(inside.furnishedRooms.includes('kitchen'), false);
  assert.ok(inside.pieceBox('q-dining-chair'));
  assert.equal(inside.furnishedRooms.includes('dining'), true);
  inside.dispose();
  // And when a queued room's build itself throws (outside per-piece catching), one warning names the room,
  // every piece in that room is added to skipped, and the remaining room still builds.
  let throwKitchen = false;
  const badRecipes = new Proxy({...RECIPES, chair: stubChair}, {
    getOwnPropertyDescriptor(target, prop) {
      if (throwKitchen && prop === 'chair') throw new Error('kitchen exploded');
      return Object.getOwnPropertyDescriptor(target, prop);
    },
  });
  const [inside2, warnings2] = warned(() => {
    const res = buildQueued(badRecipes);
    throwKitchen = true;
    res.buildNext();
    throwKitchen = false;
    res.buildNext();
    return res;
  });
  assert.equal(warnings2.length, 1);
  assert.match(String(warnings2[0][0]), /kitchen/);
  assert.ok(inside2.skipped.includes('q-kitchen-chair'));
  assert.equal(inside2.furnishedRooms.includes('kitchen'), false);
  assert.ok(inside2.pieceBox('q-dining-chair'));
  assert.equal(inside2.furnishedRooms.includes('dining'), true);
  inside2.dispose();
});

test('given up for the flat light before a room is built, that room takes the flat materials when built', () => {
  const inside = buildQueued();
  inside.fallBack();
  inside.buildRest();
  const kitchenGroup = inside.scene.getObjectByName('furniture-kitchen');
  assert.ok(kitchenGroup, 'kitchen group added to scene');
  const wood = meshOf(kitchenGroup.getObjectByName('furniture-wood'));
  assert.ok(wood && wood.material.isMeshLambertMaterial);
  assert.equal(wood.material, meshOf(inside.scene.getObjectByName('frames')).material);
  inside.dispose();
});

test('disposed with rooms queued, buildNext builds nothing and does not throw', () => {
  const inside = buildQueued();
  assert.deepEqual(inside.pending, ['kitchen', 'dining']);
  inside.dispose();
  assert.deepEqual(inside.pending, []);
  assert.equal(inside.buildNext(), null);
  assert.equal(inside.pieceBox('q-kitchen-chair'), null);
});

test('the same queued room twice: two builds give identical positions', () => {
  const one = buildQueued(), two = buildQueued();
  one.buildRest(); two.buildRest();
  for (const roomName of ['furniture-kitchen', 'furniture-dining']) {
    const a = one.scene.getObjectByName(roomName), b = two.scene.getObjectByName(roomName);
    assert.ok(a && b, roomName);
    for (const m of a.children) {
      const n = meshOf(b.getObjectByName(m.name));
      assert.ok(n, `${roomName} ${m.name}`);
      assert.deepEqual(meshOf(m).geometry.getAttribute('position').array, n.geometry.getAttribute('position').array, `${roomName} ${m.name} pos`);
      assert.deepEqual(meshOf(m).geometry.getAttribute('color').array, n.geometry.getAttribute('color').array, `${roomName} ${m.name} col`);
    }
  }
  one.dispose(); two.dispose();
});

test('a blueprint built bare has nothing pending', () => {
  const inside = build(bareInterior(I));
  assert.deepEqual(inside.pending, []);
  assert.equal(inside.buildNext(), null);
  inside.dispose();
});

// ── out of sight, not drawn (Task 6) ──
const queuedAllBlueprint = () => {
  const c = {...structuredClone(withoutRooms(I, allQueued()))};
  c.furnishLater = ['kitchen', 'dining', 'study', 'passage', 'master'];
  c.furniture.push(
    {id: 'q-kitchen-chair', kind: 'chair', room: 'kitchen', at: [4.75, 8.5], turn: 0},
    {id: 'q-dining-chair', kind: 'chair', room: 'dining', at: [9, 8.3], turn: 0},
    {id: 'q-study-chair', kind: 'chair', room: 'study', at: [14.5, 2.0], turn: 0},
    {id: 'q-passage-chair', kind: 'chair', room: 'passage', at: [12.5, 5.4], turn: 0},
    {id: 'q-master-chair', kind: 'chair', room: 'master', at: [14.5, 9.5], turn: 0},
  );
  c.obstacles = obstaclesOf(c);
  return c;
};
const buildQueuedAll = (opts = {}) => buildInterior(THREE, {interior: queuedAllBlueprint(), art: stubArt(), openings, recipes: {...RECIPES, chair: stubChair}, ...opts});

test('showFrom hides queued rooms out of sight without changing counts, furnishedRooms or skipped', () => {
  const inside = buildQueuedAll();
  inside.buildRest();
  const countsBefore = structuredClone(inside.furniture), roomsBefore = [...inside.furnishedRooms], skippedBefore = [...inside.skipped];
  inside.showFrom('kitchen');
  assert.equal(inside.shownRooms.includes('master'), false, 'master hidden from kitchen');
  for (const r of ['living', 'hall', 'kitchen', 'dining', 'study']) assert.ok(inside.shownRooms.includes(r), `${r} shown from kitchen`);
  assert.equal(required(furniture(inside.scene), 'furniture result').visible, true, 'first set stays visible');
  assert.equal(required(inside.scene.getObjectByName('furniture-master'), 'scene object').visible, false);
  assert.deepEqual(inside.furniture, countsBefore);
  assert.deepEqual(inside.furnishedRooms, roomsBefore);
  assert.deepEqual(inside.skipped, skippedBefore);
  inside.showFrom('passage');
  assert.ok(inside.shownRooms.includes('master'), 'master shown from passage');
  assert.equal(required(inside.scene.getObjectByName('furniture-master'), 'scene object').visible, true);
  inside.showFrom(null);
  assert.deepEqual(inside.shownRooms, inside.furnishedRooms, 'null shows every built room');
  assert.equal(required(furniture(inside.scene), 'furniture result').visible, true);
  inside.dispose();
});

test('a room built after showFrom takes the current answer', () => {
  const inside = buildQueuedAll();
  inside.showFrom('kitchen');
  inside.buildRest();
  assert.equal(inside.shownRooms.includes('master'), false, 'master takes kitchen answer at once');
  assert.equal(required(inside.scene.getObjectByName('furniture-master'), 'scene object').visible, false);
  assert.ok(inside.shownRooms.includes('kitchen') && inside.shownRooms.includes('study'));
  inside.dispose();
});

test('no table or malformed table: nothing hidden and one warning is logged', () => {
  const [inside, warnings] = warned(() => buildQueuedAll({sight: () => { throw new Error('sight broken'); }}));
  inside.buildRest();
  assert.equal(warnings.length, 1);
  inside.showFrom('kitchen');
  assert.deepEqual(inside.shownRooms, inside.furnishedRooms);
  // Without the table the doorway boxes hide nothing either, as the warning says.
  inside.showFrom('kitchen', planesFrom({at: [...I.spots.dresser, 1.6], facing: [7, 11.5]}));
  assert.deepEqual(inside.shownRooms, inside.furnishedRooms);
  inside.dispose();

  const [inside2, warnings2] = warned(() => buildQueuedAll({sight: () => ({kitchen: 'not-an-array'})}));
  inside2.buildRest();
  assert.equal(warnings2.length, 1);
  inside2.showFrom('kitchen');
  assert.deepEqual(inside2.shownRooms, inside2.furnishedRooms);
  inside2.dispose();
});

function planesFrom({at, facing, fovH = 100 * Math.PI / 180, aspect = 1440 / 810, pitch = 0}: {at: number[]; facing: number[]; fovH?: number; aspect?: number; pitch?: number}) {
  const [ea, ed, ez] = at;
  const ha = facing[0] - ea, hd = facing[1] - ed, len = Math.hypot(ha, hd);
  const fha = ha / len, fhd = hd / len;
  const right = [fhd, -fha, 0];
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = [fha * cp, fhd * cp, sp];
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  const hx = fovH / 2, hy = Math.atan(Math.tan(hx) / aspect);
  const plane = (n: readonly number[]) => {
    const l = Math.hypot(...n);
    const u = n.map(v => v / l);
    return [u[0], u[1], u[2], -(u[0] * ea + u[1] * ed + u[2] * ez)];
  };
  const combine = (a: readonly number[], ca: number, b: readonly number[], cb: number) => [a[0] * ca + b[0] * cb, a[1] * ca + b[1] * cb, a[2] * ca + b[2] * cb];
  return [
    plane(combine(fwd, Math.sin(hx), right, Math.cos(hx))),
    plane(combine(fwd, Math.sin(hx), right, -Math.cos(hx))),
    plane(combine(fwd, Math.sin(hy), up, Math.cos(hy))),
    plane(combine(fwd, Math.sin(hy), up, -Math.cos(hy))),
  ];
}

test('a seen room whose door is out of view is hidden, and shown again when its door enters view', () => {
  const inside = buildQueuedAll();
  inside.buildRest();
  const countsBefore = structuredClone(inside.furniture), roomsBefore = [...inside.furnishedRooms], skippedBefore = [...inside.skipped];
  const eye = [...I.spots.dresser, 1.6];
  inside.showFrom('kitchen', planesFrom({at: eye, facing: [7, 11.5]}));
  assert.ok(inside.shownRooms.includes('kitchen') && inside.shownRooms.includes('dining'));
  assert.equal(inside.shownRooms.includes('study'), false, 'study hidden when facing north-east into dining');
  assert.deepEqual(inside.furniture, countsBefore);
  assert.deepEqual(inside.furnishedRooms, roomsBefore);
  assert.deepEqual(inside.skipped, skippedBefore);
  inside.showFrom('kitchen', planesFrom({at: eye, facing: [11, .8]}));
  assert.ok(inside.shownRooms.includes('study'), 'study shown when facing the hall-study door');
  // no planes: table alone
  inside.showFrom('kitchen');
  assert.ok(inside.shownRooms.includes('study') && !inside.shownRooms.includes('master'));
  // null room shows everything whatever the planes
  inside.showFrom(null, planesFrom({at: eye, facing: [7, 11.5]}));
  assert.deepEqual(inside.shownRooms, inside.furnishedRooms);
  inside.dispose();
});

test("the visitor's own room is always shown, even facing away from its door", () => {
  const inside = buildQueuedAll();
  inside.buildRest();
  inside.showFrom('master', planesFrom({at: [14.5, 10.0, 1.6], facing: [18, 11.5]}));
  assert.ok(inside.shownRooms.includes('master'));
  inside.dispose();
});

test('a room built after showFrom with planes takes the current answer at once', () => {
  const inside = buildQueuedAll();
  inside.showFrom('kitchen', planesFrom({at: [...I.spots.dresser, 1.6], facing: [7, 11.5]}));
  inside.buildRest();
  assert.equal(inside.shownRooms.includes('study'), false);
  assert.ok(inside.shownRooms.includes('kitchen') && inside.shownRooms.includes('dining'));
  inside.dispose();
});

test('no door boxes, nothing more hidden beyond the sight table', () => {
  const [inside, warnings] = warned(() => buildQueuedAll({doors: () => { throw new Error('doors broken'); }}));
  inside.buildRest();
  assert.equal(warnings.length, 1);
  const planes = planesFrom({at: [...I.spots.dresser, 1.6], facing: [7, 11.5]});
  inside.showFrom('kitchen');
  const tableOnly = [...inside.shownRooms];
  inside.showFrom('kitchen', planes);
  assert.deepEqual(inside.shownRooms, tableOnly);
  inside.dispose();
});

// ── kitchen furniture (Task 3) ──
test('the real blueprint skips nothing once every room is built', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  inside.dispose();
});

test('every solid kitchen piece is drawn inside its footprint and stands on the floor; the flue alone rises above the range\'s height, to the ceiling', () => {
  const inside = build();
  inside.buildRest();
  const kitchenSolids = I.furniture.filter(e => e.room === 'kitchen' && KINDS[e.kind].standing === 'solid');
  assert.ok(kitchenSolids.length >= 7, `expected kitchen solids, got ${kitchenSolids.length}`);
  for (const e of kitchenSolids) {
    const box = inside.pieceBox(e.id), f = required(footprint(e), 'f'), floor = required(room(e.room), 'room result').floor * I.floorRise;
    assert.ok(box, `${e.id} is drawn`);
    for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .02 && box[k][1] <= f[k][1] + .02, `${e.id} ${k} ${box[k]} within ${f[k]}`);
    assert.ok(Math.abs(box.z[0] - floor) <= .02, `${e.id} stands on its floor: ${box.z[0]}`);
    if (e.kind === 'range') {
      assert.ok(Math.abs(box.z[1] - I.groundCeiling) <= .02, `range flue reaches ceiling: ${box.z[1]}`);
      // only the flue (narrow cylinder at the back of the range) rises above range's height
      const high = MESHES.flatMap(m => vertices(inside.scene, e.id, m)).filter(v => v.z > KINDS.range.height + .02);
      assert.ok(high.length > 10, 'flue has vertices above range height');
      const aSpan = Math.max(...high.map(v => v.a)) - Math.min(...high.map(v => v.a));
      assert.ok(aSpan <= .2, `flue is narrow: ${aSpan}`);
    } else {
      assert.ok(box.z[1] <= floor + KINDS[e.kind].height + .02, `${e.id} no taller than its kind: ${box.z[1]}`);
    }
  }
  inside.dispose();
});

test('the kitchen is one queued set within material mesh limits', () => {
  const inside = build();
  inside.buildRest();
  const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('kitchen'));
  assert.ok(set, 'kitchen set exists');
  assert.deepEqual(set.rooms, ['kitchen']);
  assert.ok(set.meshes >= 1 && set.meshes <= NO_SHADE_ALLOWED.size, `${set.meshes} meshes`);
  assert.ok(set.vertices > 0 && Number.isFinite(set.ms));
  inside.dispose();
});

test('the pans hang below the rail and in front of the wall\'s face, none in the worktop or the range', () => {
  const inside = build();
  inside.buildRest();
  const rail = required(I.furniture.find(e => e.id === 'pan-rail'), 'rail');
  const pans = I.furniture.filter(e => e.on === 'pan-rail' && e.kind === 'pan');
  assert.equal(pans.length, 5);
  const wallFace = required(rail.line, 'rail.line') - I.wall / 2;
  for (const p of pans) {
    const box = inside.pieceBox(p.id);
    assert.ok(box, `${p.id} drawn`);
    assert.ok(box.z[1] <= required(rail.z, 'rail.z') + .02, `${p.id} top ${box.z[1]} below rail ${rail.z}`);
    assert.ok(box.z[0] > KINDS.range.height + .05, `${p.id} bottom ${box.z[0]} clear of worktop/range`);
    assert.ok(box.d[1] <= wallFace + .005, `${p.id} in front of wall face: ${box.d[1]} vs ${wallFace}`);
  }
  inside.dispose();
});

test('the plates stand within the dresser\'s box, above its cupboard', () => {
  const inside = build();
  inside.buildRest();
  const dresserBox = required(inside.pieceBox('dresser'), 'dresserBox');
  const plates = I.furniture.filter(e => e.on === 'dresser' && e.kind === 'plates');
  assert.equal(plates.length, 3);
  for (const p of plates) {
    const box = inside.pieceBox(p.id);
    assert.ok(box, `${p.id} drawn`);
    assert.ok(box.a[0] >= dresserBox.a[0] - .01 && box.a[1] <= dresserBox.a[1] + .01, `${p.id} a in dresser`);
    assert.ok(box.d[0] >= dresserBox.d[0] - .01 && box.d[1] <= dresserBox.d[1] + .01, `${p.id} d in dresser`);
    assert.ok(box.z[0] >= .85 && box.z[1] <= dresserBox.z[1] + .01, `${p.id} z ${box.z} above cupboard`);
  }
  inside.dispose();
});

test('the insides of the dresser\'s shelves are darker than its sides', () => {
  const inside = build();
  inside.buildRest();
  const vs = vertices(inside.scene, 'dresser', 'furniture-wood'), box = required(inside.pieceBox('dresser'), 'box');
  const brightness = (v: {a:number; d:number; z:number; colour:number[]; n:number[]}) => mean(v.colour), sideways = vs.filter(v => v.z > .86 && Math.abs(v.n[1]) > .9);
  const outer = sideways.filter(v => v.d < box.d[0] + .015 || v.d > box.d[1] - .015);
  const inner = sideways.filter(v => v.d > box.d[0] + .02 && v.d < box.d[1] - .02);
  assert.ok(outer.length >= 8 && inner.length >= 8, `${outer.length} ${inner.length}`);
  assert.ok(mean(inner.map(brightness)) <= TUCK * 1.1 * mean(outer.map(brightness)), `${mean(inner.map(brightness))} against ${mean(outer.map(brightness))}`);
  inside.dispose();
});

test('nothing in the kitchen hangs lower than 2 m over a standable point', () => {
  const inside = build();
  inside.buildRest();
  const hanging = I.furniture.filter(e => e.room === 'kitchen' && (e.kind === 'pan-rail' || e.kind === 'pan' || e.kind === 'range'));
  for (const e of hanging) {
    for (const v of MESHES.flatMap(m => vertices(inside.scene, e.id, m))) {
      if (v.z < 2) assert.equal(floorArea(I, 0, [v.a, v.d]), false, `${e.id} vertex (${v.a.toFixed(2)}, ${v.d.toFixed(2)}, ${v.z.toFixed(2)}) over standable floor`);
    }
  }
  inside.dispose();
});

test('every surface named in SURFACES maps to a mesh that exists and a colour in the palette', () => {
  for (const name of ['wood', 'cloth', 'rug', 'stone', 'iron', 'copper', 'brass', 'china', 'enamel', 'wicker']) {
    const s = SURFACES[name];
    assert.ok(s, name);
    assert.ok(['wood', 'cloth', 'rug', 'porcelain', 'metal', 'wicker', 'stone'].includes(s.mesh), `${name} mesh ${s.mesh}`);
    assert.ok(Object.hasOwn(COLOURS, s.colour), `${name} colour ${s.colour}`);
  }
});

test('every kitchen solid has a grounding patch', () => {
  const inside = build();
  inside.buildRest();
  const kitchenSolids = I.furniture.filter(e => e.room === 'kitchen' && KINDS[e.kind].standing === 'solid');
  assert.ok(kitchenSolids.length >= 7);
  for (const e of kitchenSolids) {
    const p = patch(inside.scene, e.id);
    assert.ok(p.length > 0, `${e.id} has a grounding patch`);
    assert.ok(p.some(v => Math.abs(v.alpha - GROUND.dark) < 1e-6) && p.some(v => v.alpha === 0), e.id);
  }
  inside.dispose();
});

// ── dining room furniture (Task 4) ──
test('every solid dining piece is drawn inside its footprint and stands on the floor', () => {
  const inside = build();
  inside.buildRest();
  const diningSolids = I.furniture.filter(e => e.room === 'dining' && KINDS[e.kind].standing === 'solid');
  assert.equal(diningSolids.length, 8, 'dining table, six chairs, sideboard');
  for (const e of diningSolids) {
    const box = inside.pieceBox(e.id), f = required(footprint(e), 'f'), floor = required(room(e.room), 'room result').floor * I.floorRise;
    assert.ok(box, `${e.id} is drawn`);
    for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .02 && box[k][1] <= f[k][1] + .02, `${e.id} ${k} ${box[k]} within ${f[k]}`);
    assert.ok(Math.abs(box.z[0] - floor) <= .02, `${e.id} stands on its floor: ${box.z[0]}`);
    assert.ok(box.z[1] <= floor + KINDS[e.kind].height + .02, `${e.id} no taller than its kind: ${box.z[1]}`);
    const p = patch(inside.scene, e.id);
    assert.ok(p.length > 0, `${e.id} has a grounding patch`);
  }
  inside.dispose();
});

test('the dining room is one queued set within material mesh limits', () => {
  const inside = build();
  inside.buildRest();
  const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('dining'));
  assert.ok(set, 'dining set exists');
  assert.deepEqual(set.rooms, ['dining']);
  assert.ok(set.meshes >= 1 && set.meshes <= NO_SHADE_ALLOWED.size, `${set.meshes} meshes`);
  assert.ok(set.vertices > 0 && Number.isFinite(set.ms));
  inside.dispose();
});

test('the six dining chairs face the table: each chair\'s back is on its side away from the table\'s middle', () => {
  const inside = build();
  inside.buildRest();
  const table = required(I.furniture.find(e => e.id === 'dining-table'), 'table');
  const chairs = I.furniture.filter(e => e.room === 'dining' && e.kind === 'chair');
  assert.equal(chairs.length, 6);
  for (const ch of chairs) {
    // Vertices above seat height belong to the chair's back.
    const back = MESHES.flatMap(m => vertices(inside.scene, ch.id, m)).filter(v => v.z > required(KINDS.chair.seat, 'KINDS.chair.seat') + .1);
    assert.ok(back.length > 10, `${ch.id} has back vertices`);
    const ba = mean(back.map(v => v.a)), bd = mean(back.map(v => v.d));
    const distBack = Math.hypot(ba - required(table.at, 'table.at')[0], bd - required(table.at, 'table.at')[1]);
    const distCentre = Math.hypot(required(ch.at, 'ch.at')[0] - required(table.at, 'table.at')[0], required(ch.at, 'ch.at')[1] - required(table.at, 'table.at')[1]);
    assert.ok(distBack > distCentre + .1, `${ch.id} back (${ba.toFixed(2)}, ${bd.toFixed(2)}) farther from table than centre`);
  }
  inside.dispose();
});

test('the chairs are not all alike: two are turned off square', () => {
  const chairs = I.furniture.filter(e => e.room === 'dining' && e.kind === 'chair');
  const offSquare = chairs.filter(ch => {
    const r = Math.abs((ch.turn || 0) % (Math.PI / 2));
    return Math.min(r, Math.PI / 2 - r) > .01;
  });
  assert.ok(offSquare.length >= 2, `only ${offSquare.length} chairs off square`);
});

test('the table\'s things stand on its top, and the lamp above it hangs clear of them', () => {
  const inside = build();
  inside.buildRest();
  const top = KINDS['dining-table'].height;
  const lampZ = required(I.fittings.find(f => f.room === 'dining'), 'fittings entry').at[2];
  const onTable = I.furniture.filter(e => e.on === 'dining-table');
  assert.equal(onTable.length, 3, 'two candlesticks and a bowl');
  for (const e of onTable) {
    const box = inside.pieceBox(e.id);
    assert.ok(box, `${e.id} drawn`);
    assert.ok(Math.abs(box.z[0] - top) <= .01, `${e.id} stands on table top: ${box.z[0]} vs ${top}`);
    assert.ok(box.z[1] < lampZ - .3, `${e.id} top ${box.z[1]} clear below lamp ${lampZ}`);
  }
  inside.dispose();
});

test('the sideboard and its things stay left of the window\'s span', () => {
  const inside = build();
  inside.buildRest();
  const win = required(I.windows.find(w => w.id === 'dining'), 'win'), winLeft = win.a - win.width / 2;
  for (const e of [I.furniture.find(x => x.id === 'sideboard'), ...I.furniture.filter(x => x.on === 'sideboard')]) {
    const box = inside.pieceBox(required(e, 'e').id);
    assert.ok(box, `${required(e, 'e').id} drawn`);
    assert.ok(box.a[1] < winLeft, `${required(e, 'e').id} reaches ${box.a[1]}, window starts at ${winLeft}`);
  }
  inside.dispose();
});

test('the jug on the sideboard is its full width; the one on the mantel is still narrowed', () => {
  const inside = build();
  inside.buildRest();
  const mantelJug = inside.pieceBox('jug'), sideJug = inside.pieceBox('jug-sideboard');
  assert.ok(mantelJug && sideJug);
  const mantelDepth = mantelJug.a[1] - mantelJug.a[0];
  const sideWidth = sideJug.a[1] - sideJug.a[0], sideDepth = sideJug.d[1] - sideJug.d[0];
  assert.ok(mantelDepth < .125, `mantel jug narrowed: ${mantelDepth}`);
  assert.ok(Math.min(sideWidth, sideDepth) >= .135, `sideboard jug full width: ${sideWidth} x ${sideDepth}`);
  inside.dispose();
});

// ── study furniture (Task 4) ──
test('the study builds as one queued set of at most five meshes with shades, skips nothing, and the desk tops out at its kind\'s height', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('study'));
  assert.ok(set, 'study set exists');
  assert.deepEqual(set.rooms, ['study']);
  assert.ok(set.meshes >= 1 && set.meshes <= MESHES.length, `${set.meshes} meshes`);
  assert.ok(inside.scene.getObjectByName('furniture-study')?.getObjectByName('shades'), 'study has a shades mesh');
  const deskBox = inside.pieceBox('desk');
  assert.ok(deskBox, 'desk is drawn');
  assert.ok(Math.abs(deskBox.z[1] - KINDS.desk.height) <= .01, `desk top ${deskBox.z[1]} vs ${KINDS.desk.height}`);
  // The lamp stands at the sitter's left end, clear of the working area and on the desk.
  const lampBox = required(inside.pieceBox('desk-lamp'), 'lampBox'), desk = required(footprint(required(I.furniture.find(e => e.id === 'desk'), 'furniture entry')), 'desk');
  assert.ok(lampBox.a[0] > DESK_AREA.centre[0] + DESK_AREA.size[0] / 2 && lampBox.a[1] <= desk.a[1] && lampBox.d[0] >= desk.d[0], `lamp at ${lampBox.a}`);
  // Every solid study piece stands inside its footprint and has a grounding patch.
  const studySolids = I.furniture.filter(e => e.room === 'study' && KINDS[e.kind].standing === 'solid');
  assert.ok(studySolids.length >= 6);
  for (const e of studySolids) {
    const box = inside.pieceBox(e.id), f = required(footprint(e), 'f');
    assert.ok(box, `${e.id} drawn`);
    for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .02 && box[k][1] <= f[k][1] + .02, `${e.id} ${k} ${box[k]} within ${f[k]}`);
    assert.ok(Math.abs(box.z[0]) <= .02, `${e.id} stands on floor`);
    assert.ok(box.z[1] <= KINDS[e.kind].height + .02, `${e.id} height ${box.z[1]}`);
    assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has a grounding patch`);
  }
  // Desk lamp shade follows the study's lamp, not the living room's.
  const lit = groupShadeColour(inside, 'furniture-study', dialsFor({study: 1, living: 0}));
  assert.deepEqual(lit.map(v => +v.toFixed(6)), SHADE_WARM.map(v => +v.toFixed(6)));
  const out = groupShadeColour(inside, 'furniture-study', dialsFor({study: 0, living: 1}));
  assert.ok(out[0] / out[2] < 1.4);
  inside.dispose();
});

// ── passage and master bedroom furniture (Task 5) ──
test('the passage and master bedroom build without skipping, stay within their mesh limits, place pillows on the mattress, and follow the master lamp', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  const pSet = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('passage'));
  const mSet = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('master'));
  assert.ok(pSet && mSet, 'passage and master sets exist');
  assert.ok(pSet.meshes >= 1 && pSet.meshes <= NO_SHADE_ALLOWED.size, `passage meshes: ${pSet.meshes}`);
  assert.equal(inside.scene.getObjectByName('furniture-passage')?.getObjectByName('shades'), undefined, 'passage has no shades');
  assert.ok(mSet.meshes >= 1 && mSet.meshes <= MESHES.length, `master meshes: ${mSet.meshes}`);
  assert.ok(inside.scene.getObjectByName('furniture-master')?.getObjectByName('shades'), 'master has a shades mesh');
  const pillow1 = inside.pieceBox('pillow-1');
  assert.ok(pillow1, 'pillow-1 drawn');
  assert.ok(pillow1.z[0] >= required(KINDS['double-bed'].seat, 'fixture') - .005 && pillow1.z[0] <= required(KINDS['double-bed'].seat, 'fixture') + .02,
    `pillow-1 bottom ${pillow1.z[0]} vs mattress ${KINDS['double-bed'].seat}`);
  // Every solid piece in passage and master stands inside its footprint and has a grounding patch.
  const solids = I.furniture.filter(e => (e.room === 'passage' || e.room === 'master') && KINDS[e.kind].standing === 'solid');
  assert.ok(solids.length >= 8);
  for (const e of solids) {
    const box = inside.pieceBox(e.id), f = required(footprint(e), 'f');
    assert.ok(box, `${e.id} drawn`);
    for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .02 && box[k][1] <= f[k][1] + .02, `${e.id} ${k} ${box[k]} within ${f[k]}`);
    assert.ok(Math.abs(box.z[0]) <= .02, `${e.id} stands on floor`);
    assert.ok(box.z[1] <= KINDS[e.kind].height + .02, `${e.id} height ${box.z[1]}`);
    assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has a grounding patch`);
  }
  // Master bedroom shades follow lamps[master], not lamps[living].
  const lit = groupShadeColour(inside, 'furniture-master', dialsFor({master: 1, living: 0}));
  assert.deepEqual(lit.map(v => +v.toFixed(6)), SHADE_WARM.map(v => +v.toFixed(6)));
  const out = groupShadeColour(inside, 'furniture-master', dialsFor({master: 0, living: 1}));
  assert.ok(out[0] / out[2] < 1.4);
  inside.dispose();
});

// ── ground-floor bathroom furniture (Task 4) ──
test('the ground-floor bathroom builds as one queued set of at most four meshes with no shades, carries light weights and grounding, and places towels on rail and tub', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('bath-ground'));
  assert.ok(set, 'bath-ground set exists');
  assert.deepEqual(set.rooms, ['bath-ground']);
  assert.ok(set.meshes >= 1 && set.meshes <= NO_SHADE_ALLOWED.size, `bath-ground meshes: ${set.meshes}`);
  const grp = inside.scene.getObjectByName('furniture-bath-ground');
  assert.ok(grp, 'furniture-bath-ground group exists');
  assert.equal(grp.getObjectByName('shades'), undefined, 'bath-ground has no shades');
  const allowed = NO_SHADE_ALLOWED;
  for (const child of grp.children) {
    assert.ok(allowed.has(child.name), `allowed mesh name ${child.name}`);
    if (child.name !== 'grounding') {
      const l = meshOf(child).geometry.getAttribute('light');
      assert.ok(l, `${child.name} has light attribute`);
      for (let i = 0; i < l.count; i++) assert.ok(l.getX(i) + l.getY(i) + l.getZ(i) > 0, `${child.name} vertex ${i}`);
    }
  }
  const bathRoom = required(I.rooms.find(r => r.id === 'bath-ground'), 'bathRoom');
  const solids = I.furniture.filter(e => e.room === 'bath-ground' && KINDS[e.kind].standing === 'solid');
  assert.equal(solids.length, 4);
  for (const e of solids) {
    const box = inside.pieceBox(e.id), f = required(footprint(e), 'f');
    assert.ok(box, `${e.id} drawn`);
    for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .02 && box[k][1] <= f[k][1] + .02, `${e.id} ${k} ${box[k]} within ${f[k]}`);
    assert.ok(Math.abs(box.z[0]) <= .02, `${e.id} stands on floor`);
    assert.ok(box.z[1] <= KINDS[e.kind].height + .02, `${e.id} height ${box.z[1]}`);
    assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has a grounding patch`);
  }
  // Every bath-ground piece stays within the room's a and d bounds.
  for (const e of I.furniture.filter(x => x.room === 'bath-ground')) {
    const box = inside.pieceBox(e.id);
    assert.ok(box, `${e.id} drawn`);
    assert.ok(box.a[0] >= bathRoom.a[0] && box.a[1] <= bathRoom.a[1], `${e.id} a ${box.a}`);
    assert.ok(box.d[0] >= bathRoom.d[0] && box.d[1] <= bathRoom.d[1], `${e.id} d ${box.d}`);
  }
  const railTowel = required(inside.pieceBox('towel-rail-1'), 'railTowel');
  assert.ok(railTowel.z[0] < 1.0 && railTowel.z[1] <= 1.24, `towel on rail hangs below 1.2: ${railTowel.z}`);
  const tubTowel = required(inside.pieceBox('towel-tub'), 'tubTowel');
  assert.ok(tubTowel.z[1] >= KINDS.bathtub.height - .01 && tubTowel.z[1] <= KINDS.bathtub.height + .04, `towel on tub rests at rim: ${tubTowel.z}`);
  inside.dispose();

  // A bathtub recipe that throws skips bathtub and towel-tub together and builds the rest.
  const [broken, brokenWarnings] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, bathtub: () => { throw new Error('tub cracked'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(brokenWarnings.length, 2);
  assert.ok(broken.skipped.includes('bathtub') && broken.skipped.includes('towel-tub'));
  assert.ok(broken.skipped.includes('bath-upper-tub') && broken.skipped.includes('bath-upper-tub-towel'));
  assert.equal(broken.pieceBox('bathtub'), null);
  assert.equal(broken.pieceBox('towel-tub'), null);
  assert.ok(broken.pieceBox('basin') && broken.pieceBox('toilet') && broken.pieceBox('shower'));
  broken.dispose();
});

// ── laundry and pantry furniture (Task 5) ──
test('the laundry and pantry build as queued sets (nine sets in all), stay within their room bounds and limits, hang cloths at different heights, and draw deterministic jars on four or more shelves', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  assert.equal(required(inside.furniture, 'inside.furniture').sets.length, 17, 'seventeen furniture sets across all eighteen furnished rooms');
  const allowed = NO_SHADE_ALLOWED;
  for (const roomId of ['laundry', 'pantry']) {
    const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes(roomId));
    assert.ok(set, `${roomId} set exists`);
    assert.deepEqual(set.rooms, [roomId]);
    assert.ok(set.meshes >= 1 && set.meshes <= NO_SHADE_ALLOWED.size, `${roomId} meshes: ${set.meshes}`);
    const grp = inside.scene.getObjectByName(`furniture-${roomId}`);
    assert.ok(grp, `furniture-${roomId} group exists`);
    assert.equal(grp.getObjectByName('shades'), undefined, `${roomId} has no shades`);
    const room = required(I.rooms.find(r => r.id === roomId), 'room');
    for (const child of grp.children) {
      assert.ok(allowed.has(child.name), `${roomId} allowed mesh ${child.name}`);
      const p = meshOf(child).geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i), d = -p.getZ(i);
        assert.ok(a >= room.a[0] - 1e-6 && a <= room.a[1] + 1e-6, `${roomId} ${child.name} a=${a} in ${room.a}`);
        assert.ok(d >= room.d[0] - 1e-6 && d <= room.d[1] + 1e-6, `${roomId} ${child.name} d=${d} in ${room.d}`);
      }
      if (child.name !== 'grounding') {
        const l = meshOf(child).geometry.getAttribute('light');
        assert.ok(l, `${roomId} ${child.name} has light attribute`);
        for (let i = 0; i < l.count; i++) assert.ok(l.getX(i) + l.getY(i) + l.getZ(i) > 0, `${roomId} ${child.name} v${i}`);
      }
    }
    const solids = I.furniture.filter(e => e.room === roomId && KINDS[e.kind].standing === 'solid');
    assert.equal(solids.length, 4);
    for (const e of solids) {
      const box = inside.pieceBox(e.id), f = required(footprint(e), 'f');
      assert.ok(box, `${e.id} drawn`);
      for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .02 && box[k][1] <= f[k][1] + .02, `${e.id} ${k} ${box[k]} within ${f[k]}`);
      assert.ok(Math.abs(box.z[0]) <= .02, `${e.id} stands on floor`);
      assert.ok(box.z[1] <= KINDS[e.kind].height + .02, `${e.id} height ${box.z[1]}`);
      assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has a grounding patch`);
    }
  }
  // Cloths on the drying rack hang at different heights along its rails.
  const clothTops = ['cloth-rack-1', 'cloth-rack-2', 'cloth-rack-3'].map(id => +required(inside.pieceBox(id), 'pieceBox result').z[1].toFixed(2));
  assert.equal(new Set(clothTops).size, 3, `cloths at distinct heights: ${clothTops}`);
  // Pantry shelf draws stoneware crocks and glazed porcelain jars on at least four distinct shelves.
  const shelfJars = [...vertices(inside.scene, 'pantry-shelf-1', 'furniture-stone'), ...vertices(inside.scene, 'pantry-shelf-1', 'furniture-porcelain')];
  assert.ok(shelfJars.length > 100, 'pantry-shelf-1 has jars');
  const bands = new Set(shelfJars.map(v => Math.floor(v.z / .35)));
  assert.ok(bands.size >= 4, `jars across at least 4 shelves: ${[...bands]}`);
  const firstCount = required(required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('pantry')), 'pantry').vertices;
  inside.dispose();

  // Deterministic vertex count over two builds.
  const second = build(); second.buildRest();
  assert.equal(required(required(second.furniture, 'second.furniture').sets.find(s => s.rooms.includes('pantry')), 'pantry').vertices, firstCount);
  second.dispose();
});

// ── two-stage build queue and cross-floor showFrom (Part 4e, Task 2) ──
test('two-stage queue: buildRest(0) leaves furnishUpper pending, buildNext drains floor 0 then floor 1, buildRest(1) flushes floor 1, and cross-floor showFrom uses the stairwell gate', () => {
  const c = {...structuredClone(withoutRooms(I, allQueued()))};
  c.furnishLater = ['kitchen'];
  c.furnishUpper = ['landing', 'nook'];
  c.furniture.push(
    {id: 't-kt', kind: 'kitchen-table', room: 'kitchen', at: [4.75, 9.5], turn: 0},
    {id: 't-ls', kind: 'window-seat', room: 'landing', at: [9.8, .315], turn: Math.PI},
    {id: 't-nc', kind: 'armchair', room: 'nook', at: [8.45, 10.7], turn: .45},
  );
  c.obstacles = obstaclesOf(c);

  const inside = build(c);
  assert.deepEqual(inside.pending, ['kitchen', 'landing', 'nook']);
  assert.deepEqual(inside.pendingFor(0), ['kitchen']);
  assert.deepEqual(inside.pendingFor(1), ['landing', 'nook']);

  inside.buildRest(0);
  assert.deepEqual(inside.pendingFor(0), []);
  assert.deepEqual(inside.pendingFor(1), ['landing', 'nook']);
  assert.deepEqual(inside.pending, ['landing', 'nook']);
  assert.ok(inside.furnishedRooms.includes('kitchen') && !inside.furnishedRooms.includes('landing'));

  assert.equal(inside.buildNext(), 'landing');
  assert.deepEqual(inside.pendingFor(1), ['nook']);
  inside.buildRest(1);
  assert.deepEqual(inside.pending, []);
  assert.ok(inside.furnishedRooms.includes('landing') && inside.furnishedRooms.includes('nook'));

  // Cross-floor showFrom: facing the dining window from kitchen hides both upper rooms.
  inside.showFrom('kitchen', planesFrom({at: [...I.spots.speed[2], 1.6], facing: [10, 12]}));
  assert.equal(inside.shownRooms.includes('landing'), false);
  assert.equal(inside.shownRooms.includes('nook'), false);
  // Looking up the stairwell from hall shows landing.
  inside.showFrom('hall', planesFrom({at: [9, .8, 1.6], facing: [10.3, 4.0], pitch: .35}));
  assert.equal(inside.shownRooms.includes('landing'), true);
  // Facing away toward the front door from hall hides landing.
  inside.showFrom('hall', planesFrom({at: [9, .8, 1.6], facing: [9, 0], pitch: 0}));
  assert.equal(inside.shownRooms.includes('landing'), false);
  inside.dispose();

  // buildRest(1) can flush floor 1 without flushing floor 0 first (e.g. starting indoors on floor 1).
  const upperStart = build(c);
  upperStart.buildRest(1);
  assert.deepEqual(upperStart.pendingFor(1), []);
  assert.deepEqual(upperStart.pendingFor(0), ['kitchen']);
  assert.ok(upperStart.furnishedRooms.includes('landing') && upperStart.furnishedRooms.includes('nook'));
  assert.equal(upperStart.furnishedRooms.includes('kitchen'), false);
  upperStart.buildRest();
  assert.deepEqual(upperStart.pending, []);
  upperStart.dispose();
});

// ── landing and sky room furniture (Part 4e, Task 4) ──
test('landing and sky-room build as floor-1 queued sets of at most 4 meshes without shades, lifted to floor 1 with grounding and light weights', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  const allowed = NO_SHADE_ALLOWED;
  for (const roomId of ['landing', 'sky-room']) {
    const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes(roomId));
    assert.ok(set, `${roomId} set exists`);
    assert.ok(set.meshes >= 1 && set.meshes <= NO_SHADE_ALLOWED.size, `${roomId} meshes: ${set.meshes}`);
    const grp = inside.scene.getObjectByName(`furniture-${roomId}`);
    assert.ok(grp, `furniture-${roomId} exists`);
    assert.equal(grp.getObjectByName('shades'), undefined, `${roomId} has no shades`);
    for (const child of grp.children) {
      assert.ok(allowed.has(child.name), `${roomId} allowed mesh ${child.name}`);
      const p = meshOf(child).geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) assert.ok(p.getY(i) >= I.floorRise - .01, `${roomId} ${child.name} z=${p.getY(i)}`);
      if (child.name !== 'grounding') {
        const l = meshOf(child).geometry.getAttribute('light');
        assert.ok(l, `${roomId} ${child.name} has light attribute`);
        for (let i = 0; i < l.count; i++) assert.ok(l.getX(i) + l.getY(i) + l.getZ(i) > 0, `${roomId} ${child.name} v${i}`);
      }
    }
    const solids = I.furniture.filter(e => e.room === roomId && KINDS[e.kind].standing === 'solid' && e.kind !== 'landing-newel');   // (the landing newel carries the whole landing railing)
    for (const e of solids) {
      const box = inside.pieceBox(e.id), f = required(footprint(e), 'f');
      assert.ok(box, `${e.id} drawn`);
      for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .03 && box[k][1] <= f[k][1] + .03, `${e.id} ${k} ${box[k]} within ${f[k]}`);
      assert.ok(Math.abs(box.z[0] - I.floorRise) <= .02, `${e.id} stands on floor 1: ${box.z[0]}`);
      assert.ok(box.z[1] <= I.floorRise + KINDS[e.kind].height + .02, `${e.id} height ${box.z[1] - I.floorRise}`);
      assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has grounding`);
    }
  }
  const c1 = required(inside.pieceBox('cushion-daybed-1'), 'c1'), th = required(inside.pieceBox('throw-daybed'), 'th'), tele = required(inside.pieceBox('telescope'), 'tele');
  assert.ok(c1.z[0] >= I.floorRise + required(KINDS.daybed.seat, 'KINDS.daybed.seat') - .03, `daybed cushion on seat: ${c1.z}`);
  assert.ok(th.z[1] >= I.floorRise + required(KINDS.daybed.seat, 'KINDS.daybed.seat'), `daybed throw over seat: ${th.z}`);
  assert.ok(tele.z[1] > I.floorRise + 1.1 && tele.z[1] <= I.floorRise + KINDS.telescope.height + .02, `telescope height: ${tele.z}`);
  inside.dispose();

  // A daybed recipe that throws skips its cushions and throw while keeping telescope built.
  const [broken, brokenWarnings] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, daybed: () => { throw new Error('slat broke'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(brokenWarnings.length, 1);
  assert.ok(broken.skipped.includes('daybed') && broken.skipped.includes('cushion-daybed-1') && broken.skipped.includes('throw-daybed'));
  assert.ok(broken.pieceBox('telescope'));
  broken.dispose();
});

// ── bedrooms 2 and 3 furniture (Part 4e, Task 5) ──
test('bedrooms 2 and 3 build as floor-1 queued sets of at most 5 meshes with per-room shades, grounding and slope clearance', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  for (const roomId of ['bedroom-2', 'bedroom-3']) {
    const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes(roomId));
    assert.ok(set, `${roomId} set exists`);
    assert.ok(set.meshes >= 1 && set.meshes <= MESHES.length, `${roomId} meshes: ${set.meshes}`);
    const grp = inside.scene.getObjectByName(`furniture-${roomId}`);
    assert.ok(grp && grp.getObjectByName('shades'), `${roomId} has shades`);
    const room = required(I.rooms.find(r => r.id === roomId), 'room');
    for (const e of I.furniture.filter(x => x.room === roomId)) {
      const box = inside.pieceBox(e.id);
      assert.ok(box, `${e.id} drawn`);
      assert.ok(box.a[0] >= room.a[0] - .02 && box.a[1] <= room.a[1] + .02, `${e.id} a ${box.a}`);
      assert.ok(box.d[0] >= room.d[0] - .02 && box.d[1] <= room.d[1] + .02, `${e.id} d ${box.d}`);
      const minCeil = Math.min(ceilingHeight(I, 1, box.d[0]), ceilingHeight(I, 1, box.d[1]));
      assert.ok(box.z[1] <= I.floorRise + minCeil + .01, `${e.id} top ${box.z[1]} <= ceil ${I.floorRise + minCeil}`);
      if (KINDS[e.kind].standing === 'solid') assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has grounding`);
    }
    // Each bedroom's shade follows its own room's lamp dial, not living's.
    const lit = groupShadeColour(inside, `furniture-${roomId}`, dialsFor({[roomId]: 1, living: 0}));
    assert.deepEqual(lit.map(v => +v.toFixed(6)), SHADE_WARM.map(v => +v.toFixed(6)));
    const out = groupShadeColour(inside, `furniture-${roomId}`, dialsFor({[roomId]: 0, living: 1}));
    assert.ok(out[0] / out[2] < 1.4, `${roomId} shade stays pale when only living lamp is lit`);
  }
  inside.dispose();
});

// ── library nook furniture (Part 4e, Task 6) ──
test('library nook builds with sloped bookshelves hugging the ceiling pitch, standing-lamp shades following nook dial, 17 sets in total, and deterministic vertex count', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  assert.equal(required(inside.furniture, 'inside.furniture').sets.length, 17, '17 sets across all 18 furnished rooms (9 ground + 8 upper)');
  const nookSet = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('nook'));
  assert.ok(nookSet, 'nook set exists');
  assert.ok(nookSet.meshes >= 1 && nookSet.meshes <= 6, `nook meshes: ${nookSet.meshes}`);
  const grp = inside.scene.getObjectByName('furniture-nook');
  assert.ok(grp && grp.getObjectByName('shades'), 'nook has shades');

  // Slope-fit invariant: every vertex of the three bookcases stays below 3.0 + ceilingHeight(I, 1, d) - 0.01,
  // and each sloped bookcase rises at least 0.30 m from its south end to its north end.
  for (const id of ['nook-eave-shelves', 'nook-shelves-west', 'nook-shelves-east']) {
    const verts = [...vertices(inside.scene, id, 'furniture-wood'), ...vertices(inside.scene, id, 'furniture-cloth')];
    assert.ok(verts.length > 50, `${id} has wood and book vertices`);
    let northTop = -Infinity, southTop = -Infinity;
    for (const v of verts) {
      const ceil = I.floorRise + ceilingHeight(I, 1, v.d);
      assert.ok(v.z <= ceil - .01, `${id} vertex at d=${v.d.toFixed(3)} z=${v.z.toFixed(3)} exceeds ceiling ${ceil.toFixed(3)}`);
      if (v.d < 10.3) northTop = Math.max(northTop, v.z);
      if (v.d > 11.35) southTop = Math.max(southTop, v.z);
    }
    if (id !== 'nook-eave-shelves') {
      assert.ok(northTop - southTop >= .30, `${id} slopes up by ${(northTop - southTop).toFixed(3)} m (north ${northTop.toFixed(3)} vs south ${southTop.toFixed(3)})`);
    }
  }
  for (const e of I.furniture.filter(x => x.room === 'nook' && KINDS[x.kind].standing === 'solid')) {
    assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has grounding`);
  }
  const lit = groupShadeColour(inside, 'furniture-nook', dialsFor({nook: 1, living: 0}));
  assert.deepEqual(lit.map(v => +v.toFixed(6)), SHADE_WARM.map(v => +v.toFixed(6)));
  const out = groupShadeColour(inside, 'furniture-nook', dialsFor({nook: 0, living: 1}));
  assert.ok(out[0] / out[2] < 1.4);
  const firstCount = nookSet.vertices;
  inside.dispose();

  const second = build(); second.buildRest();
  assert.equal(required(required(second.furniture, 'second.furniture').sets.find(s => s.rooms.includes('nook')), 'nook').vertices, firstCount);
  second.dispose();
});

// ── upstairs bathroom furniture (Part 4f, Task 3) ──
test('upstairs bathroom builds as a floor-1 queued set of at most 4 meshes without shades, lifted to floor 1 and clear of the back roof slope', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  const allowed = NO_SHADE_ALLOWED;
  const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('bath-upper'));
  assert.ok(set, 'bath-upper set exists');
  assert.ok(set.meshes >= 1 && set.meshes <= NO_SHADE_ALLOWED.size, `bath-upper meshes: ${set.meshes}`);
  const grp = inside.scene.getObjectByName('furniture-bath-upper');
  assert.ok(grp, 'furniture-bath-upper group exists');
  assert.equal(grp.getObjectByName('shades'), undefined, 'bath-upper has no shades');
  const roomIdx = I.rooms.findIndex(r => r.id === 'bath-upper');
  const room = I.rooms[roomIdx];
  for (const child of grp.children) {
    assert.ok(allowed.has(child.name), `bath-upper allowed mesh ${child.name}`);
    const p = meshOf(child).geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i), d = -p.getZ(i), z = p.getY(i);
      assert.ok(a >= room.a[0] - .02 && a <= room.a[1] + .02, `bath-upper ${child.name} a=${a}`);
      assert.ok(d >= room.d[0] - .02 && d <= room.d[1] + .02, `bath-upper ${child.name} d=${d}`);
      assert.ok(z >= I.floorRise - .01, `bath-upper ${child.name} z=${z}`);
      assert.ok(z <= I.floorRise + ceilingHeight(I, 1, d) - .01, `bath-upper ${child.name} z=${z} <= ceil at d=${d}`);
    }
    if (child.name !== 'grounding') {
      const l = meshOf(child).geometry.getAttribute('light');
      assert.ok(l, `bath-upper ${child.name} has light attribute`);
      for (let i = 0; i < l.count; i++) {
        assert.ok(l.getX(i) + l.getY(i) + l.getZ(i) > 0, `bath-upper ${child.name} v${i}`);
        assert.equal(l.getW(i), roomIdx, `bath-upper ${child.name} v${i} room index`);
      }
    }
  }
  for (const e of I.furniture.filter(x => x.room === 'bath-upper' && KINDS[x.kind].standing === 'solid')) {
    const box = inside.pieceBox(e.id), f = required(footprint(e), 'f');
    assert.ok(box, `${e.id} drawn`);
    for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .02 && box[k][1] <= f[k][1] + .02, `${e.id} ${k} ${box[k]} within ${f[k]}`);
    assert.ok(Math.abs(box.z[0] - I.floorRise) <= .02, `${e.id} stands on floor 1`);
    assert.ok(box.z[1] <= I.floorRise + KINDS[e.kind].height + .02, `${e.id} height ${box.z[1] - I.floorRise}`);
    assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has grounding`);
  }
  inside.dispose();
});

// ── box room and linen cupboard furniture (Part 4f, Task 4) ──
test('box room and linen cupboard build within mesh limits (17 sets total), clear the back roof slope, draw folded linen across shelves, and isolate recipe failures', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  assert.equal(required(inside.furniture, 'inside.furniture').sets.length, 17, '17 sets across all 18 furnished rooms');
  const allowed = NO_SHADE_ALLOWED;
  for (const roomId of ['box-room', 'linen']) {
    const set = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes(roomId));
    assert.ok(set, `${roomId} set exists`);
    assert.ok(set.meshes >= 1 && set.meshes <= NO_SHADE_ALLOWED.size, `${roomId} meshes: ${set.meshes}`);
    const grp = inside.scene.getObjectByName(`furniture-${roomId}`);
    assert.ok(grp, `furniture-${roomId} group exists`);
    assert.equal(grp.getObjectByName('shades'), undefined, `${roomId} has no shades`);
    const roomIdx = I.rooms.findIndex(r => r.id === roomId);
    const room = I.rooms[roomIdx];
    for (const child of grp.children) {
      assert.ok(allowed.has(child.name), `${roomId} allowed mesh ${child.name}`);
      const p = meshOf(child).geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i), d = -p.getZ(i), z = p.getY(i);
        assert.ok(a >= room.a[0] - .02 && a <= room.a[1] + .02, `${roomId} ${child.name} a=${a}`);
        assert.ok(d >= room.d[0] - .02 && d <= room.d[1] + .02, `${roomId} ${child.name} d=${d}`);
        assert.ok(z >= I.floorRise - .01, `${roomId} ${child.name} z=${z}`);
        assert.ok(z <= I.floorRise + ceilingHeight(I, 1, d) - .01, `${roomId} ${child.name} z=${z} <= ceil ${I.floorRise + ceilingHeight(I, 1, d)} at d=${d}`);
      }
      if (child.name !== 'grounding') {
        const l = meshOf(child).geometry.getAttribute('light');
        assert.ok(l, `${roomId} ${child.name} has light attribute`);
        for (let i = 0; i < l.count; i++) {
          assert.ok(l.getX(i) + l.getY(i) + l.getZ(i) > 0, `${roomId} ${child.name} v${i}`);
          assert.equal(l.getW(i), roomIdx, `${roomId} ${child.name} v${i} room index`);
        }
      }
    }
    for (const e of I.furniture.filter(x => x.room === roomId && KINDS[x.kind].standing === 'solid')) {
      const box = inside.pieceBox(e.id), f = required(footprint(e), 'f');
      assert.ok(box, `${e.id} drawn`);
      for (const k of ['a', 'd'] as const) assert.ok(box[k][0] >= f[k][0] - .005 && box[k][1] <= f[k][1] + .005, `${e.id} ${k} ${box[k]} within ${f[k]}`);
      assert.ok(Math.abs(box.z[0] - I.floorRise) <= .02, `${e.id} stands on floor 1`);
      assert.ok(box.z[1] <= I.floorRise + KINDS[e.kind].height + .005, `${e.id} height ${box.z[1] - I.floorRise}`);
      assert.ok(patch(inside.scene, e.id).length > 0, `${e.id} has grounding`);
    }
  }
  // Both linen units carry folded cloth across at least four distinct shelf heights.
  for (const id of ['linen-press', 'linen-eave-shelf']) {
    const clothVerts = vertices(inside.scene, id, 'furniture-cloth');
    assert.ok(clothVerts.length > 100, `${id} has folded linen vertices`);
    const bands = new Set(clothVerts.map(v => Math.floor((v.z - I.floorRise) / .35)));
    assert.ok(bands.size >= 4, `${id} linen across at least 4 shelves: ${[...bands]}`);
  }
  const linenCount = required(required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('linen')), 'linen').vertices;
  inside.dispose();

  // Deterministic vertex count over two builds.
  const second = build(); second.buildRest();
  assert.equal(required(required(second.furniture, 'second.furniture').sets.find(s => s.rooms.includes('linen')), 'linen').vertices, linenCount);
  second.dispose();

  // Lower-eave slope clamping: even under a 1.35 m eave ceiling, linen-shelf clamps both carcass and folded linen below ceiling - 0.04.
  const lowEave = structuredClone(I);
  lowEave.eaveCeiling = 1.30;
  const lowBuilt = buildInterior(THREE, {interior: lowEave, art: stubArt(), openings});
  lowBuilt.buildRest();
  for (const meshName of ['furniture-wood', 'furniture-cloth']) {
    for (const v of vertices(lowBuilt.scene, 'linen-eave-shelf', meshName)) {
      const ceil = lowEave.floorRise + ceilingHeight(lowEave, 1, v.d);
      assert.ok(v.z <= ceil - .03, `low-eave linen-eave-shelf ${meshName} z=${v.z} <= ${ceil - .03}`);
    }
  }
  lowBuilt.dispose();

  // A trunk recipe that throws skips only the trunks while keeping crates and chair built.
  const [broken, brokenWarnings] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, trunk: () => { throw new Error('hinge snapped'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(brokenWarnings.length, 1);
  assert.deepEqual(new Set(broken.skipped), new Set(['trunk-1', 'trunk-2']));
  assert.equal(broken.pieceBox('trunk-1'), null);
  assert.equal(broken.pieceBox('trunk-2'), null);
  assert.ok(broken.pieceBox('box-crates') && broken.pieceBox('box-chair'));
  broken.dispose();
});

test('with realistic interiorArt, floors, wood, fabric, rug, porcelain, metal, wicker, hearthstone and wallpapers each bind their own dedicated map', () => {
  const slots = [
    'plaster', 'floorboards', 'wood', 'porcelain', 'fabric', 'rug', 'hearthstone', 'metal', 'wicker',
    'wallpaper-stripe', 'wallpaper-botanical', 'wallpaper-sprig', 'wallpaper-trellis',
  ];
  const interiorArt = {surfaces: Object.fromEntries(slots.map(s => [s, Object.assign(new THREE.Texture(), {name: `interior-${s}`})]))};
  const inside = buildInterior(THREE, {interior: I, art: stubArt(), interiorArt, openings});
  inside.buildRest();
  assert.equal(meshOf(inside.scene.getObjectByName('walls')).material.map, interiorArt.surfaces.plaster);
  assert.equal(meshOf(inside.scene.getObjectByName('walls-stripe')).material.map, interiorArt.surfaces['wallpaper-stripe']);
  assert.equal(meshOf(inside.scene.getObjectByName('walls-botanical')).material.map, interiorArt.surfaces['wallpaper-botanical']);
  assert.equal(meshOf(inside.scene.getObjectByName('walls-sprig')).material.map, interiorArt.surfaces['wallpaper-sprig']);
  assert.equal(meshOf(inside.scene.getObjectByName('walls-trellis')).material.map, interiorArt.surfaces['wallpaper-trellis']);
  assert.equal(meshOf(inside.scene.getObjectByName('floors')).material.map, interiorArt.surfaces.floorboards);
  assert.equal(meshOf(inside.scene.getObjectByName('frames')).material.map, interiorArt.surfaces.wood);
  const livingGrp = required(furniture(inside.scene), 'livingGrp');
  assert.equal(meshOf(livingGrp.getObjectByName('furniture-wood')).material.map, interiorArt.surfaces.wood);
  assert.equal(meshOf(livingGrp.getObjectByName('furniture-cloth')).material.map, interiorArt.surfaces.fabric);
  assert.equal(meshOf(livingGrp.getObjectByName('furniture-rug')).material.map, interiorArt.surfaces.rug);
  assert.equal(meshOf(livingGrp.getObjectByName('furniture-porcelain')).material.map, interiorArt.surfaces.porcelain);
  assert.equal(meshOf(livingGrp.getObjectByName('furniture-metal')).material.map, interiorArt.surfaces.metal);
  assert.equal(meshOf(livingGrp.getObjectByName('furniture-wicker')).material.map, interiorArt.surfaces.wicker);
  const bathGrp = required(inside.scene.getObjectByName('furniture-bath-ground'), 'bathGrp');
  assert.equal(meshOf(bathGrp.getObjectByName('furniture-porcelain')).material.map, interiorArt.surfaces.porcelain);
  // Bathtub outer rolled rim enamel vertices are crisp bright white (>0.9 linear on all channels), not yellow stonework.
  const tub = vertices(inside.scene, 'bathtub', 'furniture-porcelain').filter(v => v.z > .584);
  assert.ok(tub.length > 20);
  for (const v of tub) assert.ok(v.colour[0] > .9 && v.colour[1] > .9 && v.colour[2] > .9, `porcelain rim white: ${v.colour}`);
  inside.fallBack();
  assert.ok(meshOf(bathGrp.getObjectByName('furniture-porcelain')).material.isMeshLambertMaterial);
  assert.equal(meshOf(bathGrp.getObjectByName('furniture-porcelain')).material.map, interiorArt.surfaces.porcelain);
  inside.dispose();
});


test('master double-bed turned posts orient wood grain vertically along post height (swapUv)', () => {
  const {scene, buildRest, dispose} = buildInterior(THREE, {interior: I, art: stubArt(), openings});
  buildRest(0);
  const master = required(scene.getObjectByName('furniture-master'), 'master');
  const wood = meshOf(master.getObjectByName('furniture-wood'));
  const bed = required(I.furniture.find(e => e.room === 'master' && e.kind === 'double-bed'), 'bed');
  const p = wood.geometry.getAttribute('position'), uv = wood.geometry.getAttribute('uv');
  // Find vertices near the tallest head-post shaft (z between 0.35 and 0.90) and verify u varies along z (height) rather than circumference.
  const pts = [];
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), d = -p.getZ(i), z = p.getY(i);
    if (z > .45 && z < .85 && Math.hypot(a - required(bed.at, 'bed.at')[0], d - required(bed.at, 'bed.at')[1]) > .85) pts.push({z, u: uv.getX(i), v: uv.getY(i)});
  }
  assert.ok(pts.length >= 16, 'expected turned post shaft vertices');
  // Compare u spread vs v spread along the vertical shaft: with swapUv=true, u spans height (~0.4 m / tile) while v wraps small circumference (~0.23 m / tile).
  const span = (arr: readonly number[]) => Math.max(...arr) - Math.min(...arr);
  const uSpan = span(pts.map(x => x.u)), vSpan = span(pts.map(x => x.v));
  assert.ok(uSpan > vSpan, `expected vertical u span (${uSpan.toFixed(3)}) > circumferential v span (${vSpan.toFixed(3)})`);
  dispose();
});

test('study white floor cabinet, climbing wall ivy, and white/light-purple moth orchids build cleanly, stay in bounds, carry light, and isolate failures', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  const studySet = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('study'));
  assert.ok(studySet && studySet.meshes <= 8, `study including pictures has at most 8 meshes (got ${studySet?.meshes})`);
  const studyRoom = required(I.rooms.find(r => r.id === 'study'), 'studyRoom');
  const wallFace = studyRoom.d[1] - I.wall / 2;

  // Floor cabinet: crisp white porcelain carcass with iron bar pulls, sitting flush in its footprint on the floor.
  const cabBox = inside.pieceBox('study-cabinet');
  assert.ok(cabBox, 'study-cabinet is drawn');
  assert.ok(Math.abs(cabBox.z[0]) <= .01 && Math.abs(cabBox.z[1] - KINDS['floor-cabinet'].height) <= .01, `cabinet z ${cabBox.z}`);
  assert.ok(vertices(inside.scene, 'study-cabinet', 'furniture-porcelain').length > 200, 'cabinet white body on porcelain');
  assert.ok(vertices(inside.scene, 'study-cabinet', 'furniture-metal').length >= 40, 'cabinet iron bar pulls on metal');

  // Potted ivy: sits on the left of the cabinet top, vines climb well up the back wall clear of plaster and ceiling.
  const ivyBox = inside.pieceBox('study-ivy');
  assert.ok(ivyBox, 'study-ivy is drawn');
  assert.ok(ivyBox.z[1] >= KINDS['floor-cabinet'].height + 1.2, `ivy climbs high up wall: ${ivyBox.z[1]}`);
  assert.ok(ivyBox.z[1] < I.groundCeiling - .2, `ivy stays below ceiling: ${ivyBox.z[1]}`);
  assert.ok(ivyBox.d[1] <= wallFace + 1e-4, `ivy stays in front of back wall face: ${ivyBox.d[1]} <= ${wallFace}`);
  assert.ok(ivyBox.a[0] >= studyRoom.a[0] + I.wall / 2 && ivyBox.a[1] <= studyRoom.a[1] - I.wall / 2, `ivy a within study: ${ivyBox.a}`);

  // Two moth orchids: to the right of the ivy pot on the cabinet top, white vs light-purple petal palettes distinct.
  const wBox = inside.pieceBox('study-orchid-white'), pBox = inside.pieceBox('study-orchid-purple');
  assert.ok(wBox && pBox, 'both moth orchids drawn');
  const ivyPotA = mean(vertices(inside.scene, 'study-ivy', 'furniture-porcelain').map(v => v.a));
  const wPotA = mean(vertices(inside.scene, 'study-orchid-white', 'furniture-porcelain').map(v => v.a));
  const pPotA = mean(vertices(inside.scene, 'study-orchid-purple', 'furniture-porcelain').map(v => v.a));
  assert.ok(wPotA > ivyPotA + .25 && pPotA > wPotA + .2, `left-to-right order ivy (${ivyPotA.toFixed(2)}) < white (${wPotA.toFixed(2)}) < purple (${pPotA.toFixed(2)})`);
  assert.ok(Math.abs(wBox.z[0] - KINDS['floor-cabinet'].height) <= .01 && Math.abs(pBox.z[0] - KINDS['floor-cabinet'].height) <= .01, 'orchids rest on cabinet top');
  assert.ok(wBox.z[1] > KINDS['floor-cabinet'].height + .40 && pBox.z[1] > KINDS['floor-cabinet'].height + .45, 'orchid flower spikes arch above pots');

  // Verify petal coloration: white orchid has bright neutral-white bloom vertices; light-purple orchid has lavender/purple blooms (R and B well above G).
  const wCloth = vertices(inside.scene, 'study-orchid-white', 'furniture-cloth').filter(v => v.z > KINDS['floor-cabinet'].height + .28);
  const pCloth = vertices(inside.scene, 'study-orchid-purple', 'furniture-cloth').filter(v => v.z > KINDS['floor-cabinet'].height + .28);
  const whitePetals = wCloth.filter(v => v.colour[0] > .85 && v.colour[1] > .85 && v.colour[2] > .82);
  const purplePetals = pCloth.filter(v => v.colour[2] > v.colour[1] + .18 && v.colour[0] > v.colour[1] + .10);
  assert.ok(whitePetals.length >= 60, `white orchid has bright white petals (${whitePetals.length})`);
  assert.ok(purplePetals.length >= 60, `light purple orchid has lavender/purple petals (${purplePetals.length})`);

  // Verify potting medium in all three pots faces upward (nz > 0) and sits strictly above each pot's inner ceramic infill across its radius.
  const cabTop = KINDS['floor-cabinet'].height;
  for (const [id, ceramicFloor, maxZ] of [
    ['study-ivy', cabTop + .144, cabTop + .166],
    ['study-orchid-white', cabTop + .112, cabTop + .125],
    ['study-orchid-purple', cabTop + .112, cabTop + .125],
  ] as const) {
    // Turned potting medium disc has upward normals (nz > 0.8) strictly above ceramic floor (excluding orchid bamboo stake end-cap).
    const medium = vertices(inside.scene, id, 'furniture-wood').filter(v => v.z <= maxZ && v.n[2] > .8);
    assert.ok(medium.length >= 24, `${id} has upward-facing potting medium disc (${medium.length})`);
    for (const v of medium) {
      assert.ok(v.z > ceramicFloor + .001, `${id} potting medium z=${v.z.toFixed(4)} above ceramic floor ${ceramicFloor.toFixed(4)}`);
    }
    // Cast downward rays 2 cm and 4 cm off the pot's centre and confirm the first front-facing hit is wood soil/bark, not ceramic.
    const potVerts = vertices(inside.scene, id, 'furniture-porcelain');
    const pa = mean(potVerts.map(v => v.a)), pd = mean(potVerts.map(v => v.d));
    const grp = required(groupFor(inside.scene, id), 'grp');
    for (const off of [.02, -.02, .04]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(pa + off, maxZ + .1, -pd), new THREE.Vector3(0, -1, 0));
      const hits = ray.intersectObjects([meshOf(grp.getObjectByName('furniture-wood')), meshOf(grp.getObjectByName('furniture-porcelain'))], false);
      assert.ok(hits.length > 0, `${id} downward ray at off=${off} hits pot`);
      assert.equal(hits[0].object.name, 'furniture-wood', `${id} downward ray at off=${off} hits wood potting medium before ceramic (hit ${hits[0].object.name} at y=${hits[0].point.y.toFixed(4)})`);
    }
  }

  // Every vertex of the cabinet and plants carries non-zero study light weights.
  const studyIdx = I.rooms.findIndex(r => r.id === 'study');
  for (const id of ['study-cabinet', 'study-ivy', 'study-orchid-white', 'study-orchid-purple']) {
    const vs = LIT_MESHES.flatMap(m => vertices(inside.scene, id, m));
    assert.ok(vs.length > 50, `${id} has lit vertices`);
    for (const v of vs) {
      assert.ok(v.light && v.light[0] + v.light[1] + v.light[2] > 0, `${id} vertex lit`);
      assert.equal(v.light[3], studyIdx, `${id} weighed in study`);
    }
  }
  const studyVerts = studySet.vertices;
  inside.dispose();

  // Deterministic vertex count over two builds.
  const second = build(); second.buildRest();
  assert.equal(required(required(second.furniture, 'second.furniture').sets.find(s => s.rooms.includes('study')), 'study').vertices, studyVerts);
  second.dispose();

  // Failure isolation: a broken floor-cabinet recipe skips the cabinet and all three plants set on it cleanly,
  // and the study's accessible description omits the skipped cabinet, ivy, and orchids.
  const [broken, brokenWarnings] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, 'floor-cabinet': () => { throw new Error('cabinet hinge broke'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(brokenWarnings.length, 1);
  for (const id of ['study-cabinet', 'study-ivy', 'study-orchid-white', 'study-orchid-purple']) {
    assert.ok(broken.skipped.includes(id), `${id} skipped with cabinet`);
    assert.equal(broken.pieceBox(id), null, `${id} not drawn`);
  }
  assert.ok(broken.pieceBox('bookshelf-study-2') && broken.pieceBox('desk'), 'rest of study still builds');
  const desc = sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'study', furnished: true, skippedPieces: broken.skipped}).description;
  assert.match(desc, /desk stands at the window and bookshelves holding a globe, a microscope and a sextant stand along the back wall/i);
  assert.doesNotMatch(desc, /cabinet|ivy|orchid/i, `skipped cabinet/plants omitted from description: ${desc}`);
  broken.dispose();
});

test('study bookshelf globe, microscope, and sextant sit cleanly on distinct cleared shelves, carry light, and isolate failures', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);
  const studySet = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('study'));
  assert.ok(studySet && studySet.meshes <= 8, `study including pictures has at most 8 meshes (got ${studySet?.meshes})`);

  const shelfEntry = I.furniture.find(e => e.id === 'bookshelf-study-2');
  const shelfBox = inside.pieceBox('bookshelf-study-2');
  assert.ok(shelfEntry && shelfBox, 'bookshelf-study-2 is drawn');

  // Verify each instrument sits squarely on its designated shelf, below the next shelf board, and inside the bookcase depth & bay.
  const ids = [['study-globe', 'globe'], ['study-sextant', 'sextant'], ['study-microscope', 'microscope']] as const;
  const shelfIndices = new Set();
  for (const [id, kind] of ids) {
    const slot = BOOKSHELF_SLOTS[kind];
    const zShelf = BOOKSHELF_SHELVES[slot.shelf];
    const box = inside.pieceBox(id);
    assert.ok(box, `${id} is drawn`);
    shelfIndices.add(slot.shelf);
    assert.ok(Math.abs(box.z[0] - zShelf) <= .01, `${id} rests on shelf z=${zShelf} (got ${box.z[0].toFixed(4)})`);
    assert.ok(box.z[1] < zShelf + .35, `${id} clears shelf above: ${box.z[1].toFixed(3)} < ${(zShelf + .35).toFixed(3)}`);
    assert.ok(box.d[0] >= shelfBox.d[0] - .005 && box.d[1] <= shelfBox.d[1] + .005, `${id} depth ${box.d} inside shelf ${shelfBox.d}`);
    const centerA = required(shelfEntry.at, 'shelfEntry.at')[0] + slot.x;
    assert.ok(box.a[0] >= centerA - slot.halfW + .02 && box.a[1] <= centerA + slot.halfW - .02,
      `${id} a=${box.a.map(v => v.toFixed(3))} sits cleanly inside cleared slot [${(centerA - slot.halfW).toFixed(3)}, ${(centerA + slot.halfW).toFixed(3)}]`);
  }
  assert.equal(shelfIndices.size, 3, 'globe, microscope, and sextant are scattered across 3 distinct shelves');

  // Verify books on bookshelf-study-2 do not intrude into any cleared instrument slot, while flanking books exist on both sides within that instrument's own bay.
  const bookVerts = vertices(inside.scene, 'bookshelf-study-2', 'furniture-cloth');
  assert.ok(bookVerts.length > 400, `study bookcase still holds plenty of books (${bookVerts.length})`);
  const [shelfHx] = KINDS.bookshelf.size.map(v => v / 2), shelfT = .03;
  for (const [id, kind] of ids) {
    const slot = BOOKSHELF_SLOTS[kind], zShelf = BOOKSHELF_SHELVES[slot.shelf];
    const [bayX0, bayX1] = slot.x < 0 ? [-shelfHx + shelfT, -shelfT / 2] : [shelfT / 2, shelfHx - shelfT];
    const bayLoA = required(shelfEntry.at, 'shelfEntry.at')[0] + bayX0, bayHiA = required(shelfEntry.at, 'shelfEntry.at')[0] + bayX1;
    const loA: number = required(shelfEntry.at, 'shelfEntry.at')[0] + slot.x - slot.halfW + .005;
    const hiA: number = required(shelfEntry.at, 'shelfEntry.at')[0] + slot.x + slot.halfW - .005;
    const onShelf = bookVerts.filter(v => v.z >= zShelf - .005 && v.z <= zShelf + .34);
    const inBay = onShelf.filter(v => v.a >= bayLoA - .005 && v.a <= bayHiA + .005);
    assert.ok(inBay.some(v => v.a < loA) && inBay.some(v => v.a > hiA), `${id} bay [${bayLoA.toFixed(2)}, ${bayHiA.toFixed(2)}] has flanking books on both sides`);
    const intruding: typeof onShelf = onShelf.filter(v => v.a > loA && v.a < hiA);
    assert.equal(intruding.length, 0, `${id} cleared pocket has no overlapping books (found ${intruding.length})`);
  }

  // Verify UV quality on generated meshes:
  // 1) Globe porcelain sphere has split seam & per-wedge pole UVs (zero triangles wrapping ΔU > 0.25).
  // 2) Sextant wooden cradle & brass/porcelain soupBox faces carry non-degenerate planar UVs (zero zero-area UV triangles on wood).
  const triRange = (id: string, meshName: string) => {
    const grp = required(groupFor(inside.scene, id), 'grp'), mesh = required(grp.getObjectByName(meshName), 'mesh');
    const range = grp.userData.pieces.get(id).find((r: MeshRange) => r.mesh === meshName);
    const pos = meshOf(mesh).geometry.getAttribute('position'), uv = meshOf(mesh).geometry.getAttribute('uv'), idx = required(meshOf(mesh).geometry.index, 'mesh indices').array, tris = [];
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      if (a >= range.first && a < range.first + range.count) {
        tris.push({
          uv: [[uv.getX(a), uv.getY(a)], [uv.getX(b), uv.getY(b)], [uv.getX(c), uv.getY(c)]],
          maxZ: Math.max(pos.getY(a), pos.getY(b), pos.getY(c)),
        });
      }
    }
    return tris;
  };
  const globeTris = triRange('study-globe', 'furniture-porcelain');
  assert.ok(globeTris.length > 500, `globe has sphere triangles (${globeTris.length})`);
  const seamWrapped = globeTris.filter(({uv: [a, b, c]}) => Math.max(a[0], b[0], c[0]) - Math.min(a[0], b[0], c[0]) > .25);
  assert.equal(seamWrapped.length, 0, `globe has no seam-wrapped UV triangles (found ${seamWrapped.length})`);

  const sexShelfZ = BOOKSHELF_SHELVES[BOOKSHELF_SLOTS.sextant.shelf];
  const sexCradleTris = triRange('study-sextant', 'furniture-wood').filter(t => t.maxZ <= sexShelfZ + .06);
  assert.equal(sexCradleTris.length, 60, `sextant walnut cradle has 60 triangles (got ${sexCradleTris.length})`);
  const zeroUvCradle = sexCradleTris.filter(({uv: [a, b, c]}) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) < 1e-8);
  assert.equal(zeroUvCradle.length, 0, `sextant walnut cradle has zero degenerate-UV triangles (found ${zeroUvCradle.length})`);

  // Verify sextant uses the specified 60° (±30°) sector rather than a wider 70° sweep.
  const sexSlot = BOOKSHELF_SLOTS.sextant, sexA0 = required(shelfEntry.at, 'shelfEntry.at')[0] + sexSlot.x, sexD0 = required(shelfEntry.at, 'shelfEntry.at')[1] + sexSlot.y;
  const sexC = Math.cos(sexSlot.turn), sexS = Math.sin(sexSlot.turn);
  const sexLocalX = vertices(inside.scene, 'study-sextant', 'furniture-metal').map(v => (v.a - sexA0) * sexC + (v.d - sexD0) * sexS);
  const sexHalfSpan = Math.max(...sexLocalX.map(Math.abs));
  assert.ok(sexHalfSpan >= .090 && sexHalfSpan <= .102, `sextant 60° sector half-span ≈ 0.095 m (got ${sexHalfSpan.toFixed(4)})`);

  // Verify living room bookcase is completely unaffected (still has books across its full bays).
  const livingBooks = vertices(inside.scene, 'bookshelf', 'furniture-cloth');
  assert.ok(livingBooks.length > 800, `living room bookcase untouched (${livingBooks.length})`);

  // Verify material and color signatures:
  // Globe: blue oceans, green/ochre continents, pale polar ice on porcelain; brass meridian on metal; walnut pedestal on wood.
  const globePorc = vertices(inside.scene, 'study-globe', 'furniture-porcelain');
  const oceanVerts = globePorc.filter(v => v.colour[2] > v.colour[0] + .20 && v.colour[2] > v.colour[1] + .08);
  const landVerts = globePorc.filter(v => v.colour[1] > v.colour[2] + .06);
  const iceVerts = globePorc.filter(v => v.colour[0] > .75 && v.colour[1] > .75 && v.colour[2] > .75);
  assert.ok(oceanVerts.length >= 120, `globe has rich ocean vertices (${oceanVerts.length})`);
  assert.ok(landVerts.length >= 80, `globe has continent vertices (${landVerts.length})`);
  assert.ok(iceVerts.length >= 12, `globe has polar ice vertices (${iceVerts.length})`);
  assert.ok(vertices(inside.scene, 'study-globe', 'furniture-metal').length >= 100, 'globe has brass meridian & pins');
  assert.ok(vertices(inside.scene, 'study-globe', 'furniture-wood').length >= 100, 'globe has turned walnut base');

  // Microscope: brass & dark iron on metal, glass mirror/slide/ocular on porcelain.
  const micMetal = vertices(inside.scene, 'study-microscope', 'furniture-metal');
  const micPorc = vertices(inside.scene, 'study-microscope', 'furniture-porcelain');
  assert.ok(micMetal.length >= 300, `microscope brass/iron body (${micMetal.length})`);
  assert.ok(micPorc.length >= 30, `microscope mirror, slide, and ocular lens (${micPorc.length})`);

  // Sextant: walnut cradle & handle on wood, brass A-frame/arc/arm/telescope on metal, silver scale & filters on porcelain.
  assert.ok(vertices(inside.scene, 'study-sextant', 'furniture-wood').length >= 60, 'sextant walnut cradle & handle');
  assert.ok(vertices(inside.scene, 'study-sextant', 'furniture-metal').length >= 300, 'sextant brass frame, arc & optics');
  assert.ok(vertices(inside.scene, 'study-sextant', 'furniture-porcelain').length >= 60, 'sextant silver scale, mirrors & shade filters');

  // Every vertex of all 3 instruments carries valid non-zero study light weights.
  const studyIdx = I.rooms.findIndex(r => r.id === 'study');
  for (const [id] of ids) {
    const vs = LIT_MESHES.flatMap(m => vertices(inside.scene, id, m));
    assert.ok(vs.length > 200, `${id} has lit vertices`);
    for (const v of vs) {
      assert.ok(v.light && v.light[0] + v.light[1] + v.light[2] > 0, `${id} vertex lit`);
      assert.equal(v.light[3], studyIdx, `${id} weighed in study`);
    }
  }
  const studyVerts = studySet.vertices;
  inside.dispose();

  // Deterministic vertex count across two builds.
  const second = build(); second.buildRest();
  assert.equal(required(required(second.furniture, 'second.furniture').sets.find(s => s.rooms.includes('study')), 'study').vertices, studyVerts);
  second.dispose();

  // Failure isolation: a broken bookshelf recipe skips bookshelf-study-2 and all 3 instruments set on it, omitting them from sceneText.
  const [brokenShelf, shelfWarns] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, bookshelf: () => { throw new Error('shelf collapsed'); }}});
    res.buildRest();
    return res;
  });
  assert.ok(shelfWarns.length >= 1);
  for (const id of ['bookshelf-study-2', 'study-globe', 'study-microscope', 'study-sextant']) {
    assert.ok(brokenShelf.skipped.includes(id), `${id} skipped with bookshelf`);
    assert.equal(brokenShelf.pieceBox(id), null, `${id} not drawn`);
  }
  // What a visitor's own puzzles put in the study, in the words of the rest, and only there.
  const puzzled = (puzzle: {boxes: number; unfinished: string | null; hung: readonly string[]} | null | undefined, rest?: {room?: string | null; skippedPieces?: readonly string[]; furnished?: boolean}) => sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'study', furnished: true, puzzle, ...rest}).description, all = {boxes: 3, unfinished: 'The Sealed Sea', hung: ['The Lakeside Cottage', 'Lanterns on the Lake'], atTable: false};
  assert.match(puzzled(all), /along the back wall\. Three puzzle boxes are stacked on the desk\. An unfinished jigsaw of “The Sealed Sea” lies beside them\. Finished jigsaws of “The Lakeside Cottage” and “Lanterns on the Lake” hang in frames on the front wall\. /);
  assert.match(puzzled({boxes: 1, unfinished: 'The Lakeside Cottage', hung: []}), /A puzzle box lies on the desk\. An unfinished jigsaw of “The Lakeside Cottage” lies beside it\. /); assert.match(puzzled({boxes: 2, unfinished: null, hung: ['The Sealed Sea']}), /Two puzzle boxes are stacked on the desk\. A finished jigsaw of “The Sealed Sea” hangs in a frame on the front wall\. /);
  for (const [puzzle, rest] of [[null], [undefined], [{boxes: 0, unfinished: null, hung: []}], [all, {furnished: false}], [all, {room: 'entry hall'}], [all, {room: null}], [all, {skippedPieces: ['desk']}]] as const) assert.doesNotMatch(puzzled(puzzle, rest), /puzzle|jigsaw/i);
  const shelfDesc = sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'study', furnished: true, skippedPieces: brokenShelf.skipped}).description;
  assert.doesNotMatch(shelfDesc, /bookshel|globe|microscope|sextant/i, `skipped shelf/instruments omitted: ${shelfDesc}`);
  brokenShelf.dispose();

  // Individual failure isolation: a broken sextant skips only study-sextant while keeping bookshelf-study-2, globe, and microscope.
  const [brokenSex, sexWarns] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, sextant: () => { throw new Error('arc cracked'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(sexWarns.length, 1);
  assert.deepEqual(brokenSex.skipped, ['study-sextant']);
  assert.equal(brokenSex.pieceBox('study-sextant'), null);
  assert.ok(brokenSex.pieceBox('bookshelf-study-2') && brokenSex.pieceBox('study-globe') && brokenSex.pieceBox('study-microscope'));
  const sexDesc = sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'study', furnished: true, skippedPieces: brokenSex.skipped}).description;
  assert.match(sexDesc, /bookshelves holding a globe and a microscope/i);
  assert.doesNotMatch(sexDesc, /sextant/i);
  brokenSex.dispose();
});

// ── Sky room (observatory) pedestal & 60 cm ship in a bottle ──
test('sky room pedestal and 60 cm ship in a bottle build cleanly with translucent Fresnel glass, ship inside bottle, valid sky-room light weights, fallback, and failure isolation', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);

  const skySet = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('sky-room'));
  assert.ok(skySet && skySet.meshes <= 8, `sky-room meshes within check-116 limit (<= 8): ${skySet?.meshes}`);
  const grp = required(inside.scene.getObjectByName('furniture-sky-room'), 'grp');
  const glassMesh = meshOf(grp.getObjectByName('furniture-glass'));
  assert.ok(glassMesh, 'sky-room has translucent furniture-glass mesh');
  assert.equal(glassMesh.material.transparent, true);
  assert.equal(glassMesh.material.depthWrite, false);

  // Zero glass meshes emitted in other rooms (zero added draw calls outside sky-room).
  for (const s of required(inside.furniture, 'inside.furniture').sets) {
    if (s.rooms.includes('sky-room')) continue;
    const g = inside.scene.getObjectByName(s.rooms.length > 1 ? 'furniture' : `furniture-${s.rooms[0]}`);
    assert.equal(g?.getObjectByName('furniture-glass') ?? null, null, `${s.rooms} emits no glass mesh`);
  }

  // Pedestal stands on floor 1 within its footprint and reaches 1.10 m tall.
  const pedEntry = required(I.furniture.find(e => e.id === 'sky-pedestal'), 'pedEntry');
  const pedBox = inside.pieceBox('sky-pedestal'), pedFoot = required(footprint(pedEntry), 'pedFoot');
  assert.ok(pedBox);
  assert.ok(Math.abs(pedBox.z[0] - I.floorRise) <= .01, `pedestal stands on floor 1: ${pedBox.z[0]}`);
  assert.ok(Math.abs(pedBox.z[1] - (I.floorRise + KINDS.pedestal.height)) <= .01, `pedestal height 1.1 m: ${pedBox.z[1]}`);
  assert.ok(pedBox.a[0] >= pedFoot.a[0] - .01 && pedBox.a[1] <= pedFoot.a[1] + .01, 'pedestal within footprint a');
  assert.ok(pedBox.d[0] >= pedFoot.d[0] - .01 && pedBox.d[1] <= pedFoot.d[1] + .01, 'pedestal within footprint d');
  assert.ok(vertices(inside.scene, 'sky-pedestal', 'furniture-wood').length >= 120, 'pedestal wood');
  assert.ok(vertices(inside.scene, 'sky-pedestal', 'furniture-metal').length >= 40, 'pedestal brass plaque & capital band');
  assert.ok(vertices(inside.scene, 'sky-pedestal', 'furniture-cloth').length >= 4, 'pedestal velvet pad');

  // Ship in a bottle rests on pedestal top (z = 4.10 m), with glass bottle length ~0.60 m (60 cm) in local frame.
  const shipBox = inside.pieceBox('sky-ship-bottle');
  assert.ok(shipBox);
  assert.ok(Math.abs(shipBox.z[0] - (I.floorRise + KINDS.pedestal.height)) <= .01, `ship cradle rests on pedestal top: ${shipBox.z[0]}`);
  assert.ok(shipBox.z[1] <= I.floorRise + KINDS.pedestal.height + KINDS['ship-in-a-bottle'].height + .005, 'ship within height budget');

  const c = Math.cos(required(pedEntry.turn, 'pedEntry.turn')), s = Math.sin(required(pedEntry.turn, 'pedEntry.turn'));
  const toLocal = (v: {a:number; d:number; z:number; colour:number[]; n:number[]}) => {
    const da = v.a - required(pedEntry.at, 'pedEntry.at')[0], dd = v.d - required(pedEntry.at, 'pedEntry.at')[1];
    return [da * c + dd * s, -da * s + dd * c, v.z - (I.floorRise + KINDS.pedestal.height)];
  };
  const glassLocal = vertices(inside.scene, 'sky-ship-bottle', 'furniture-glass').map(toLocal);
  assert.ok(glassLocal.length >= 200, `spun glass bottle vertices (${glassLocal.length})`);
  const gxMin = Math.min(...glassLocal.map(p => p[0])), gxMax = Math.max(...glassLocal.map(p => p[0]));
  const bottleLen = gxMax - gxMin;
  assert.ok(Math.abs(bottleLen - .60) <= .005, `glass bottle length is 60 cm: ${bottleLen.toFixed(4)} m`);

  // Ship sails, hull/masts (excluding cradle & cork), and sculpted ocean stay strictly inside the bottle barrel radius (<= 0.110 m from [0, 0.176]).
  const zc = .176;
  const sailLocal = vertices(inside.scene, 'sky-ship-bottle', 'furniture-cloth').map(toLocal);
  assert.ok(sailLocal.length >= 200, `billowing sails, pennants & rigging (${sailLocal.length})`);
  for (const [x, y, z] of sailLocal) {
    assert.ok(x >= -.284 && x <= .140, `sail/rigging x=${x.toFixed(4)} inside bottle`);
    assert.ok(Math.hypot(y, z - zc) <= .107, `sail/rigging radial ${Math.hypot(y, z - zc).toFixed(4)} inside glass`);
  }
  const oceanVerts = vertices(inside.scene, 'sky-ship-bottle', 'furniture-porcelain');
  const oceanSeaLocal = oceanVerts.map(toLocal).filter(([x]) => x < .20);
  assert.ok(oceanSeaLocal.length >= 150, `sculpted ocean waves (${oceanSeaLocal.length})`);
  for (const [, y, z] of oceanSeaLocal) {
    assert.ok(Math.hypot(y, z - zc) <= .109, `ocean vertex inside glass (${Math.hypot(y, z - zc).toFixed(4)})`);
  }
  // Crimson pennants present in cloth & Prussian-teal ocean present in porcelain.
  const redPennants = vertices(inside.scene, 'sky-ship-bottle', 'furniture-cloth').filter(v => v.colour[0] > .55 && v.colour[1] < .25);
  assert.ok(redPennants.length >= 8, `crimson ship pennants (${redPennants.length})`);
  const blueSea = oceanVerts.filter(v => v.colour[2] > v.colour[0] + .10);
  assert.ok(blueSea.length >= 80, `Prussian-teal miniature sea (${blueSea.length})`);

  // Every vertex of pedestal and ship-in-a-bottle carries valid non-zero sky-room light weights.
  const skyIdx = I.rooms.findIndex(r => r.id === 'sky-room');
  for (const id of ['sky-pedestal', 'sky-ship-bottle']) {
    const vs = LIT_MESHES.flatMap(m => vertices(inside.scene, id, m));
    assert.ok(vs.length > 200, `${id} has lit vertices`);
    for (const v of vs) {
      assert.ok(v.light && v.light[0] + v.light[1] + v.light[2] > 0, `${id} vertex lit`);
      assert.equal(v.light[3], skyIdx, `${id} weighed in sky-room`);
    }
  }

  // fallBack() swaps furniture-glass to a translucent Lambert material.
  inside.fallBack();
  assert.ok(glassMesh.material.isMeshLambertMaterial, 'glass falls back to MeshLambertMaterial');
  assert.equal(glassMesh.material.transparent, true);
  assert.equal(glassMesh.material.depthWrite, false);
  inside.dispose();

  // Failure isolation: a broken pedestal skips both pedestal and ship-in-a-bottle and omits both from sceneText.
  const [brokenPed, pedWarns] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, pedestal: () => { throw new Error('pedestal split'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(pedWarns.length, 1);
  assert.deepEqual([...brokenPed.skipped].sort(), ['sky-pedestal', 'sky-ship-bottle']);
  assert.equal(brokenPed.pieceBox('sky-pedestal'), null);
  assert.equal(brokenPed.pieceBox('sky-ship-bottle'), null);
  const pedDesc = sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'sky room', furnished: true, skippedPieces: brokenPed.skipped}).description;
  assert.match(pedDesc, /daybed and cushions lie under the roof window, a small telescope beside them/i);
  assert.doesNotMatch(pedDesc, /pedestal|ship in a bottle|bottle/i);
  brokenPed.dispose();

  // Individual failure isolation: a broken ship-in-a-bottle skips only sky-ship-bottle while keeping sky-pedestal.
  const [brokenShip, shipWarns] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, 'ship-in-a-bottle': () => { throw new Error('bottle broke'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(shipWarns.length, 1);
  assert.deepEqual(brokenShip.skipped, ['sky-ship-bottle']);
  assert.ok(brokenShip.pieceBox('sky-pedestal'));
  assert.equal(brokenShip.pieceBox('sky-ship-bottle'), null);
  const shipDesc = sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'sky room', furnished: true, skippedPieces: brokenShip.skipped}).description;
  assert.match(shipDesc, /display pedestal/i);
  assert.doesNotMatch(shipDesc, /ship in a bottle|bottle/i);
  brokenShip.dispose();
});

// ── Sky room Explorer's Observatory decor, cartography atlas, and framed butterfly specimen case ──
test('sky room explorer observatory pieces build cleanly with cartography atlas, butterfly specimen case, glass bell jar and lantern, valid light weights, fallback, and failure isolation', () => {
  const [inside, warnings] = warned(() => { const res = build(); res.buildRest(); return res; });
  assert.deepEqual(inside.skipped, []);
  assert.equal(warnings.length, 0);

  const skySet = required(inside.furniture, 'inside.furniture').sets.find(s => s.rooms.includes('sky-room'));
  assert.ok(skySet && skySet.meshes === 8, `sky-room has 8 merged meshes (including atlas & glass): ${skySet?.meshes}`);
  const grp = required(inside.scene.getObjectByName('furniture-sky-room'), 'grp');
  const atlasMesh = meshOf(grp.getObjectByName('furniture-atlas'));
  assert.ok(atlasMesh, 'sky-room emits furniture-atlas mesh');

  // Zero furniture-atlas meshes emitted in any other room (0 draw-call impact outside sky-room).
  for (const s of required(inside.furniture, 'inside.furniture').sets) {
    if (s.rooms.includes('sky-room')) continue;
    const g = inside.scene.getObjectByName(s.rooms.length > 1 ? 'furniture' : `furniture-${s.rooms[0]}`);
    assert.equal(g?.getObjectByName('furniture-atlas') ?? null, null, `${s.rooms} emits no atlas mesh`);
  }

  // Every new explorer piece builds with valid sky-room light weights and lies inside floor 1 / ceiling clearance.
  const skyIdx = I.rooms.findIndex(r => r.id === 'sky-room');
  const explorerIds = [
    'sky-chart-table', 'sky-map-chest', 'sky-map-rack', 'sky-floor-globe', 'sky-obs-stool', 'sky-trunk',
    'sky-ships-wheel', 'sky-storm-painting', 'sky-west-instruments', 'sky-chart-south-1', 'sky-chart-south-2', 'sky-chart-south-3',
    'sky-wall-map-north', 'sky-butterfly-case', 'sky-plate-north-west', 'sky-plate-north-east', 'sky-compass-panel',
    'sky-armillary', 'sky-table-chart', 'sky-bell-jar', 'sky-astrolabe', 'sky-star-atlas', 'sky-lantern-rope',
  ];
  for (const id of explorerIds) {
    const box = inside.pieceBox(id);
    assert.ok(box, `${id} built`);
    assert.ok(box.z[0] >= I.floorRise - .01, `${id} above floor 1: ${box.z[0]}`);
    const vs = LIT_MESHES.flatMap(m => vertices(inside.scene, id, m));
    assert.ok(vs.length >= 20, `${id} has lit vertices (${vs.length})`);
    for (const v of vs) {
      assert.ok(v.light && v.light[0] + v.light[1] + v.light[2] > 0, `${id} vertex lit`);
      assert.equal(v.light[3], skyIdx, `${id} weighed in sky-room`);
    }
  }

  // Storm-at-sea sailing ship painting has stepped walnut gallery frame, gilt inner slip + brass nameplate, and oil canvas in furniture-atlas.
  assert.ok(vertices(inside.scene, 'sky-storm-painting', 'furniture-wood').length >= 120, 'storm painting gallery frame');
  assert.ok(vertices(inside.scene, 'sky-storm-painting', 'furniture-metal').length >= 60, 'storm painting gilt slip & brass plaque');
  assert.ok(vertices(inside.scene, 'sky-storm-painting', 'furniture-atlas').length >= 4, 'storm painting canvas');

  // Butterfly specimen case has wooden shadowbox, atlas specimen board, 3D cloth butterfly wing reliefs, brass pins, and translucent glass glazing.
  assert.ok(vertices(inside.scene, 'sky-butterfly-case', 'furniture-wood').length >= 60, 'butterfly case shadowbox');
  assert.ok(vertices(inside.scene, 'sky-butterfly-case', 'furniture-atlas').length >= 4, 'butterfly case specimen board');
  assert.ok(vertices(inside.scene, 'sky-butterfly-case', 'furniture-cloth').length >= 48, 'butterfly case 3D wing reliefs');
  assert.ok(vertices(inside.scene, 'sky-butterfly-case', 'furniture-metal').length >= 40, 'butterfly case brass pins');
  assert.ok(vertices(inside.scene, 'sky-butterfly-case', 'furniture-glass').length >= 4, 'butterfly case glass pane');

  // Set-on explorer pieces rest cleanly on their parent surfaces.
  assert.ok(Math.abs(required(inside.pieceBox('sky-armillary'), 'pieceBox result').z[0] - (I.floorRise + KINDS['chart-table'].height)) <= .01);
  assert.ok(Math.abs(required(inside.pieceBox('sky-bell-jar'), 'pieceBox result').z[0] - (I.floorRise + KINDS['map-chest'].height)) <= .01);
  assert.ok(Math.abs(required(inside.pieceBox('sky-star-atlas'), 'pieceBox result').z[0] - (I.floorRise + KINDS['observation-stool'].height)) <= .01);
  assert.ok(Math.abs(required(inside.pieceBox('sky-lantern-rope'), 'pieceBox result').z[0] - (I.floorRise + KINDS['explorer-trunk'].height)) <= .01);

  // Glass specimen bell jar and hurricane lantern contribute translucent glass geometry.
  assert.ok(vertices(inside.scene, 'sky-bell-jar', 'furniture-glass').length >= 80, 'bell jar glass dome');
  assert.ok(vertices(inside.scene, 'sky-lantern-rope', 'furniture-glass').length >= 40, 'storm lantern glass chimney');

  // Without interiorArt, furniture-atlas stays mapless (flat matte parchment vertex colours, never yard hills).
  assert.equal(atlasMesh.material.map, null, 'atlas avoids sampling unrelated yard hills when unloaded');

  // setExplorerAtlas() binds a lazily loaded texture onto the lit material, and fallBack() preserves it on Lambert.
  const lazyAtlas = new THREE.Texture();
  inside.setExplorerAtlas(lazyAtlas);
  assert.equal(atlasMesh.material.map, lazyAtlas, 'setExplorerAtlas binds lazy texture onto lit atlas material');
  inside.fallBack();
  assert.ok(atlasMesh.material.isMeshLambertMaterial, 'atlas falls back to MeshLambertMaterial');
  assert.equal(atlasMesh.material.map, lazyAtlas, 'fallBack preserves bound explorer-atlas texture');
  lazyAtlas.dispose();
  inside.dispose();

  // Failure isolation: a broken chart-table skips chart-table, armillary, and table-chart while keeping the rest of sky-room and honest sceneText.
  const [brokenTable, tableWarns] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, 'chart-table': () => { throw new Error('table split'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(tableWarns.length, 1);
  assert.deepEqual([...brokenTable.skipped].sort(), ['sky-armillary', 'sky-chart-table', 'sky-table-chart']);
  const tableDesc = sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'sky room', furnished: true, skippedPieces: brokenTable.skipped}).description;
  assert.match(tableDesc, /framed butterfly specimen case/i);
  assert.doesNotMatch(tableDesc, /chart table|armillary/i);
  brokenTable.dispose();

  // Failure isolation: a broken butterfly-case skips only sky-butterfly-case and omits it from sceneText.
  const [brokenCase, caseWarns] = warned(() => {
    const res = buildInterior(THREE, {interior: I, art: stubArt(), openings, recipes: {...RECIPES, 'butterfly-case': () => { throw new Error('case broke'); }}});
    res.buildRest();
    return res;
  });
  assert.equal(caseWarns.length, 1);
  assert.deepEqual(brokenCase.skipped, ['sky-butterfly-case']);
  const caseDesc = sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'sky room', furnished: true, skippedPieces: brokenCase.skipped}).description;
  assert.match(caseDesc, /chart table with a brass armillary sphere/i);
  assert.doesNotMatch(caseDesc, /butterfly/i);
  brokenCase.dispose();
});

test('pictures share one lit material, right side up and readable on every wall, including queued sets', () => {
  const inside = build(), tex = new THREE.Texture();
  const first = meshOf(inside.scene.getObjectByName('furniture-pictures'));
  assert.equal(first.material.map, null);
  inside.setWallArt(tex);
  inside.buildRest();
  const sets = new Set<THREE.Object3D>();
  for (const [id, picture] of Object.entries(PICTURES)) {
    const e = required(I.furniture.find(p => p.id === id), 'e'), r = required(room(e.room), 'r'), group = required(groupFor(inside.scene, id), 'group');
    const mesh = required(group.getObjectByName('furniture-pictures'), 'mesh'), uv = meshOf(mesh).geometry.getAttribute('uv');
    const range = group.userData.pieces.get(id).find((p: MeshRange) => p.mesh === mesh.name);
    sets.add(group);
    assert.equal(meshOf(mesh).material, first.material);
    assert.equal(meshOf(mesh).material.map, tex);
    const points = vertices(inside.scene, id, mesh.name);
    const [l,b,right,t] = picture.uv, eps = 1e-6;
    const side = r[required(e.wall, 'wall')][0] === e.line ? 1 : -1;
    const x = (p: {a:number; d:number}) => e.wall === 'a' ? p.d * side : -p.a * side;
    const xs = points.map(x), zs = points.map(p => p.z);
    const lo = Math.min(...xs), low = Math.min(...zs), width = Math.max(...xs) - lo, height = Math.max(...zs) - low;
    assert.ok(width > 0 && height > 0);
    points.forEach((p, k) => {
      assert.ok(Math.abs(uv.getX(range.first+k) - (l + (right-l)*(x(p)-lo)/width)) < eps, id);
      assert.ok(Math.abs(uv.getY(range.first+k) - (b + (t-b)*(p.z-low)/height)) < eps, id);
      assert.ok(required(p.light, 'p.light').every(Number.isFinite) && required(p.spill, 'p.spill').every(Number.isFinite));
      assert.equal(required(p.light, 'p.light')[3], I.rooms.indexOf(r));
    });
  }
  assert.equal(sets.size, 10);
  inside.fallBack();
  assert.ok(first.material.isMeshLambertMaterial);
  for (const set of sets) assert.equal(meshOf(set.getObjectByName('furniture-pictures')).material.map, tex);
  inside.dispose();
});
