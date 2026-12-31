import {test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {required} from '../shared/guards.ts';
import {BOX, CHESS_BOX, CHESS_KEY, CHESS_VERSION, boxToShip, gameWaits} from '../shared/lakeside-chess.ts';
import {parseMove} from '../shared/chess/board.ts';
import {newGame, play, resign} from '../shared/chess/game.ts';
import {VERSION, pack, type Kept} from '../shared/chess/record.ts';
import {DESTINATIONS} from '../shared/ship-plan.ts';
import {shipEye} from '../shared/ship-walk.ts';
import {PLAIN} from '../public/space/chess/finish.ts';
import {createIsland} from '../public/space/chess/scene.ts';
import {toThree} from '../public/space/geometry.ts';
import {createShipActions} from '../public/space/ship/actions.ts';
import {buildChessBox, chessTarget, createChessBox, waitingGame} from '../public/space/ship/chess-box.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {PATIENCE, askForBox, unlessLate} from '../public/space/ship/index.ts';
import {aboardShelf} from '../public/space/mementos/aboard.ts';
import {bakeMemento} from '../public/space/mementos/models.ts';
import {SPARKS, createSparks} from '../public/space/mementos/sparks.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {canRest, restHeight} from '../shared/resting.ts';
import {chessSwitch} from '../public/space/view-settings.ts';
import {scanSurfaces} from '../scripts/mesh-overlap.ts';

const CLEAR = {s: [.16, .84], p: [-.70, .60]} as const, STATES = [{open: 0, waiting: false}, {open: 0, waiting: true}, ...Array.from({length: 40}, (_, i) => ({open: (i + 1) / 40, waiting: i % 2 === 0}))];
const seat = required(DESTINATIONS.find(({id}) => id === '05'), 'great cabin');
const vector = (point: readonly number[]) => new THREE.Vector3(...toThree(point));

const meshes = (root: THREE.Object3D) => {
  const found: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  root.traverse(o => { if (o instanceof THREE.Mesh && o.geometry instanceof THREE.BufferGeometry && o.material instanceof THREE.Material) found.push(o); });
  return found;
};
/** What is drawn of a mesh, as triangles in the ship's own frame: [station, port, height]. */
function* drawn(mesh: THREE.Mesh<THREE.BufferGeometry>) {
  const position = mesh.geometry.getAttribute('position'), index = required(mesh.geometry.index, 'index'), {start, count} = mesh.geometry.drawRange;
  for (let i = start; i < Math.min(index.count, start + count); i += 3) yield [0, 1, 2].map(j => { const {x, y, z} = new THREE.Vector3().fromBufferAttribute(position, index.getX(i + j)).applyMatrix4(mesh.matrixWorld); return [x, -z, y]; });
}
function boxed(t: TestContext) {
  const box = createChessBox(THREE, {art: null}); t.after(() => box.dispose()); box.group.updateMatrixWorld(true);
  return {...box, set(state: {open: number; waiting: boolean}) { box.set(state); box.group.updateMatrixWorld(true); }};
}
function cabin(t: TestContext) {
  const decks = createDecks(THREE), box = boxed(t), scene = new THREE.Scene(); t.after(() => decks.dispose());
  scene.add(decks.scene, box.group); decks.update({}); scene.updateMatrixWorld(true);
  return {decks, box, scene};
}

test('the tray and the opened box stay inside the clear cushion, level, and meet nothing on their way', t => {
  const {decks, box} = cabin(t), around = new THREE.Box3();
  for (const state of STATES) {
    box.set(state);
    for (const mesh of meshes(box.group)) for (const triangle of drawn(mesh)) for (const [s, p, h] of triangle) {
      assert.ok(s >= CLEAR.s[0] && s <= CLEAR.s[1] && p >= CLEAR.p[0] && p <= CLEAR.p[1], `${JSON.stringify(state)}: ${[s, p, h]}`);
      // The feet stand in the cushion. All the rest is above it.
      if (h > -1.866) around.expandByPoint(vector([s, p, h]));
    }
  }
  // Pillows, blanket, cushion, the ledge under the windows and the shutters, open, closed and between.
  const triangle = new THREE.Triangle();
  for (const shutters of [0, .3, .6, 1]) {
    decks.update({actions: {shutters: Array<number>(5).fill(shutters)}}); decks.scene.updateMatrixWorld(true);
    for (const mesh of meshes(decks.scene)) for (const corners of drawn(mesh)) {
      triangle.setFromPointsAndIndices(corners.map(vector), 0, 1, 2); assert.ok(!around.intersectsTriangle(triangle), `${mesh.name} at ${corners[0]}`);
    }
  }
  // And nothing is left hanging over the cushion: every foot goes down into it.
  const [s, p] = CHESS_BOX.centre, k = CHESS_BOX.scale, ray = new THREE.Raycaster();
  for (const x of [-5.2, 5.2]) for (const z of [-4.4, 4.4]) {
    ray.set(vector([s + z * k, p + x * k, -1.8]), new THREE.Vector3(0, -1, 0)); const cushion = required(ray.intersectObjects(decks.scene.children)[0], 'cushion').point.y;
    const foot = Math.min(...meshes(box.group).flatMap(mesh => [...drawn(mesh)].flat().filter(([a, b]) => Math.hypot(a - s - z * k, b - p - x * k) < .03).map(([, , h]) => h)));
    assert.ok(foot < cushion && foot > cushion - .05, `${foot}, ${cushion}`);
  }
});

test('opened, it is the same box as the island, in the same place', t => {
  const box = boxed(t), island = createIsland(THREE, {tier: 'plain', textures: PLAIN}); t.after(() => island.dispose()); box.set({open: 1, waiting: false}); island.scene.updateMatrixWorld(true);
  assert.deepEqual(boxToShip([0, 0, 0]), [...CHESS_BOX.centre]);
  // Rank 1 faces the cabin, and light's left hand is to starboard.
  const a1 = boxToShip([-3.5, 0, 3.5]), h1 = boxToShip([3.5, 0, 3.5]), a8 = boxToShip([-3.5, 0, -3.5]); assert.ok(a1[0] > a8[0] && h1[1] > a1[1] && a1[1] < CHESS_BOX.centre[1]); assert.ok(Math.abs(a1[0] - a8[0] - 7 * CHESS_BOX.scale) < 1e-9);
  const real = required(meshes(island.scene).find(({name}) => name === 'box'), 'island box'), down = new THREE.Vector3(0, -1, 0), ray = new THREE.Raycaster(); let seen = 0, tints = 0;
  const colour = ({face, object}: THREE.Intersection) => { assert.ok(face && object instanceof THREE.Mesh && object.geometry instanceof THREE.BufferGeometry); return new THREE.Color().fromBufferAttribute(object.geometry.getAttribute('color'), face.a); };
  // Everywhere over it, right to the brass on its corners: as high, and of the same stuff.
  for (let x = -5.53; x <= 5.54; x += .1383) for (let z = -4.65; z <= 4.66; z += .1271) {
    ray.set(new THREE.Vector3(x, 3, z), down); const [there] = ray.intersectObject(real);
    ray.set(vector(boxToShip([x, 3, z])), down); const [here] = ray.intersectObject(box.group); if (!there) { assert.ok(!here || here.point.y < boxToShip([0, BOX.bottom, 0])[2] + 1e-6); continue; }
    assert.ok(here, `${x}, ${z}`); seen++; assert.ok(Math.abs(boxToShip([0, there.point.y, 0])[2] - here.point.y) < 2.5e-4, `${x}, ${z}: ${there.point.y}`);
    const a = colour(there), b = colour(here); if (Math.abs(a.r / b.r - a.g / b.g) < .02 * a.r / b.r && Math.abs(a.r / b.r - a.b / b.b) < .02 * a.r / b.r) tints++;
  }
  assert.ok(seen > 5000 && tints > seen * .985, `${tints} of ${seen}`);
});

test('shut, it is one leaf deep and level, with the first rank to the cabin', t => {
  const box = boxed(t), bounds = () => { const all = new THREE.Box3(); for (const mesh of meshes(box.group)) for (const corner of [...drawn(mesh)].flat()) if (corner[2] > boxToShip([0, BOX.bottom + .4, 0])[2]) all.expandByPoint(vector(corner)); return all; };
  const {scale: k} = CHESS_BOX, [hinge] = boxToShip([0, 0, 0]), shut = bounds(); assert.ok(Math.abs(shut.max.x - hinge - (BOX.z + .014) * k) < 1e-6); assert.ok(shut.min.x > hinge - .05 * k);
  const heights = [1, 2, 3, 4].map(z => { const ray = new THREE.Raycaster(vector(boxToShip([.9, 6, z])), new THREE.Vector3(0, -1, 0)); return ray.intersectObject(box.group)[0].point.y; }); assert.ok(Math.max(...heights) - Math.min(...heights) < .0005, `${heights}`);
  // Ajar, its near edge is four degrees up, and there is a pawn in the gap.
  const pawnless = [...meshes(box.group)].reduce((sum, mesh) => sum + [...drawn(mesh)].length, 0); box.set({open: 0, waiting: true}); assert.ok(Math.abs(bounds().max.y - shut.max.y - Math.sin(4 * Math.PI / 180) * BOX.z * k) < .001);
  assert.ok([...meshes(box.group)].reduce((sum, mesh) => sum + [...drawn(mesh)].length, 0) > pawnless); assert.ok(bounds().max.x > shut.max.x + .1 * k, 'his head is out in the light');
  const eye = vector(shipEye(seat)); let head = 0;
  for (let x = -5; x <= 5; x += .05) for (let y = -.3; y <= .6; y += .05) {
    const to = vector(boxToShip([x, y, 4.8])), [hit] = new THREE.Raycaster(eye, to.sub(eye).normalize()).intersectObject(box.group); const {object, face} = hit; assert.ok(object instanceof THREE.Mesh && face); const [r, g, b] = new THREE.Color().fromBufferAttribute(object.geometry.getAttribute('color'), face.a); if (hit.point.x > shut.max.x && g / r > .6 && b / r > .2) head++;
  }
  assert.ok(head > 20, `${head}`);
  box.set({open: 0, waiting: false}); assert.deepEqual(bounds(), shut, 'and it shuts again without being built again');
});

test('under the lid it is dark until the lid lifts', t => {
  const box = boxed(t), day = () => meshes(box.group).map(({geometry}) => Array.from({length: geometry.getAttribute('light').count}, (_, i) => geometry.getAttribute('light').getX(i)));
  box.set({open: 1, waiting: false}); const open = day(); box.set({open: 0, waiting: true}); const ajar = day(); box.set({open: .2, waiting: true}); const lifting = day();
  const dimmed = open.flat().map((v, i) => ajar.flat()[i] / v); assert.ok(dimmed.some(k => k < .3) && dimmed.some(k => k === 1)); lifting.flat().forEach((v, i) => assert.ok(v >= ajar.flat()[i] - 1e-6 && v <= open.flat()[i] + 1e-6));
  // The outside of it is as light shut as open: what is seen from over the window seat, a hand's breadth in from the edges.
  for (let x = -5; x <= 5; x += .5) for (let z = .3; z < 4.5; z += .4) { box.set({open: 0, waiting: false}); const [{object, face}] = new THREE.Raycaster(vector(boxToShip([x, 6, z])), new THREE.Vector3(0, -1, 0)).intersectObject(box.group); assert.ok(face); const at = meshes(box.group).findIndex(mesh => mesh === object), i = face.a; assert.equal(day()[at][i], open[at][i]); }
  box.set({open: 1, waiting: false}); assert.deepEqual(day(), open);
});

test('it is two draw calls at most, in one material, and little to draw', t => {
  const box = boxed(t);
  for (const state of STATES) { box.set(state); const seen = meshes(box.group).filter(({visible}) => visible); assert.ok(seen.length <= 2); assert.equal(new Set(seen.map(({material}) => material)).size, 1); }
  const triangles = meshes(box.group).reduce((sum, {geometry}) => sum + required(geometry.index, 'index').count / 3, 0); assert.ok(triangles < 3000, `${triangles}`); t.diagnostic(`${triangles} triangles`);
});

test('a press on the box is for the chess set, and one on bare cushion for the seat', t => {
  const {decks, box, scene} = cabin(t), camera = new THREE.PerspectiveCamera(68, 1, .04, 120), canvas = {getBoundingClientRect: () => ({left: 0, top: 0, width: 100, height: 100})}; let opened = 0;
  const c = createShipActions(THREE, scene, camera, canvas, {saved: {}, chess: chessTarget, openChess() { opened++; }}); t.after(() => c.dispose()); c.sync(seat);
  const press = (point: readonly number[]) => {
    camera.position.copy(vector(shipEye(seat))); camera.lookAt(vector(point)); camera.updateMatrixWorld(); decks.update({pose: seat, camera}); scene.updateMatrixWorld(true);
    opened = 0; const took = c.tap(seat, 50, 50), {mode} = c.state; c.back(); return opened ? 'chess' : took ? mode : null;
  };
  for (const state of [{open: 0, waiting: false}, {open: 0, waiting: true}]) {
    box.set(state);
    for (const x of [-5, -2, 0, 3, 5.3]) for (const [y, z] of [[.8, .4], [.8, 2.5], [.88, 4.3], [-.3, 4.64]]) assert.equal(press(boxToShip([x, y, z])), 'chess', `${x}, ${y}, ${z}`);
    if (state.waiting) assert.equal(press(boxToShip([1.5, .25, 4.8])), 'chess');
    for (const [s, p] of [[.5, .3], [.6, .5], [.8, .2], [.85, -.25], [.6, .12], [.7, -.63]]) assert.equal(press([s, p, -1.9]), 'seated', `${s}, ${p}`);
  }
});

test('what a visitor leaves on the floor before the window seat stays below the box', t => {
  // The eye is always above the box, so nothing that stays below it can hide it or take a press meant for it.
  const {decks} = cabin(t), sparks = createSparks(THREE).material, shelf = aboardShelf(THREE, {decks, sparks}), lowest = boxToShip([0, BOX.bottom, 0])[2] - .06;
  MEMENTOS.forEach(({id}, i) => {
    const position: [number, number] = [1, -1.5 + i * .27], spot = {place: 'ship' as const, surface: 'living', position, yaw: 0}; while (!canRest(spot)) position[0] += .01; assert.ok(position[0] < 1.6, `${id} lies close to the seat`);
    const height = restHeight(spot), baked = bakeMemento(THREE, id, spot, height, [0, 0, 1]); shelf.add(baked, spot, sparks);
    assert.ok(Math.max(baked.box.max.y, height + SPARKS.low + SPARKS.rise[1] + SPARKS.size[1]) < lowest, id);
  });
});

test('nothing it adds shares a plane with anything else that shows', t => {
  // The script looks from everywhere on board. This is only the box itself, at the angles it can rest at.
  const box = boxed(t);
  for (const state of [{open: 0, waiting: false}, {open: 0, waiting: true}, {open: 1, waiting: false}]) {
    box.set(state); const found: string[] = [];
    scanSurfaces(box.group, () => true, (a, b) => {
      const middle = a.p.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(3), eyes = [[1.6, -.3, -.8], [1.3, -1.4, -.9], [1.3, 1, -.9], [.8, .44, -1.2]];
      // Out of sight inside a joint, two faces can't flicker.
      if (eyes.some(eye => { const from = vector(eye), hit = new THREE.Raycaster(from, middle.clone().sub(from).normalize()).intersectObject(box.group)[0]; return hit && hit.point.distanceTo(middle) < 1e-4; })) found.push(`${a.i}, ${b.i} at ${middle.toArray()}`);
    }, {depth: .00005, drawRange: true}); assert.deepEqual(found, [], JSON.stringify(state));
  }
});

const kept = (moves: string, end = false): Kept => { const game = moves.split(' ').filter(Boolean).reduce((game, move) => play(game, parseMove(move)), newGame()); return {opponent: 'cook', minutes: 0, warnings: false, game: end ? resign(game, 0) : game, left: null, seed: 5, intro: false}; };
test('only a game that waits leaves it ajar', () => {
  const record = (game: Kept) => JSON.stringify(pack(game, 3)), waiting = record(kept('e2e4 e7e5'));
  assert.equal(VERSION, CHESS_VERSION); assert.equal(gameWaits(waiting), true); assert.equal(gameWaits(record(kept(''))), false); assert.equal(gameWaits(record(kept('e2e4 e7e5', true))), false);
  const with_ = (over: object) => JSON.stringify({...JSON.parse(waiting), ...over});
  assert.equal(gameWaits(with_({version: 0})), false); assert.equal(gameWaits(with_({version: .5})), false);
  for (const text of [null, undefined, '', '{', 'null', '[]', '7', '"waiting"', with_({waiting: 'true'}), with_({waiting: 1}), with_({waiting: undefined}), with_({version: VERSION + 1}), with_({version: '1'}), with_({version: undefined}), with_({version: 0})]) assert.equal(gameWaits(text), false, String(text));
  const asked: string[] = []; assert.equal(waitingGame({getItem: key => { asked.push(key); return waiting; }}), true); assert.deepEqual(asked, [CHESS_KEY]); assert.equal(CHESS_KEY, 'a-view:chess:celestial');
  assert.equal(waitingGame(null), false); assert.equal(waitingGame({getItem() { throw new Error('blocked'); }}), false);
});

test('it is built in many short steps, and gives back whatever was made if it is stopped or fails', () => {
  // Counts what is made and thrown away of everything the graphics card would hold, and can fail at the nth.
  const counted = (failAt = Infinity) => {
    const live = new Set<object>(); let made = 0; const make = (thing: object) => { if (made + 1 === failAt) throw new Error('No more room'); live.add(thing); made++; };
    class Shape<A extends THREE.NormalOrGLBufferAttributes = THREE.NormalBufferAttributes> extends THREE.BufferGeometry<A> { constructor() { super(); make(this); } override dispose() { live.delete(this); super.dispose(); } }
    class Paint extends THREE.MeshBasicMaterial { constructor(options?: THREE.MeshBasicMaterialParameters) { super(options); make(this); } override dispose() { live.delete(this); super.dispose(); } }
    return {three: {...THREE, BufferGeometry: Shape, MeshBasicMaterial: Paint}, live, get made() { return made; }};
  };
  const whole = counted(), steps = buildChessBox(whole.three, {art: null}); let count = 0, next = steps.next(); while (!next.done) { count++; next = steps.next(); }
  assert.ok(count >= 20, `${count} steps`); assert.equal(whole.live.size, 3); next.value.dispose(); assert.equal(whole.live.size, 0);
  let begun = 0;
  for (let stop = 0; stop <= count; stop++) {
    const some = counted(), building = buildChessBox(some.three, {art: null}); for (let i = 0; i < stop; i++) building.next();
    building.return(next.value); if (some.made) begun++; assert.equal(some.live.size, 0, `stopped after ${stop}`);
  }
  assert.ok(begun > 3, 'some were stopped with things made');
  for (const failAt of [1, 2, 3]) { const short = counted(failAt); assert.throws(() => createChessBox(short.three, {art: null}), /No more room/); assert.equal(short.made, failAt - 1); assert.equal(short.live.size, 0); }
});

test('what is no number leaves it shut', t => {
  const box = boxed(t), lid = required(box.group.getObjectByName('ship/chess-lid'), 'lid'); box.set({open: 0, waiting: false}); const shut = lid.rotation.x;
  for (const open of [NaN, Infinity, -Infinity]) { box.set({open: 1, waiting: false}); box.set({open, waiting: false}); assert.equal(lid.rotation.x, shut, String(open)); }
  for (const mesh of meshes(box.group)) assert.ok([...mesh.geometry.getAttribute('light').array].every(Number.isFinite));
});

test('what can be pressed is what is drawn, down to the foot of the apron', t => {
  const box = boxed(t), around = new THREE.Box3();
  for (const waiting of [false, true]) { box.set({open: 0, waiting}); for (const mesh of meshes(box.group)) for (const [s, p, h] of [...drawn(mesh)].flat()) if (h > boxToShip([0, -1.43, 0])[2]) around.expandByPoint(new THREE.Vector3(s, p, h)); }
  const low = chessTarget.at.map((v, i) => v - chessTarget.half[i]), high = chessTarget.at.map((v, i) => v + chessTarget.half[i]);
  around.min.toArray().forEach((v, i) => assert.ok(v > low[i] && v < low[i] + .01, `${i}: ${v}, ${low[i]}`)); around.max.toArray().forEach((v, i) => assert.ok(v < high[i] && v > high[i] - .01, `${i}: ${v}, ${high[i]}`));
});

test('it is lit as the cabin is, falls back whole, and is gone after a visit', t => {
  const freed: string[] = [], box = createChessBox(THREE, {art: null}), parts = meshes(box.group), listen = () => { for (const {name, geometry, material} of meshes(box.group)) { geometry.addEventListener('dispose', () => freed.push(`${name} shape`)); material.addEventListener('dispose', () => freed.push(`${name} material`)); } }; listen();
  for (const {geometry} of parts) for (const name of ['position', 'normal', 'color', 'uv', 'light', 'spill']) assert.equal(geometry.getAttribute(name).count, geometry.getAttribute('position').count, name);
  assert.equal(box.lit, true); assert.ok(parts.every(({material}) => material.customProgramCacheKey().endsWith('-ship-receivers')));
  box.update({calendar: {light: .5}, variant: 'final'}, true); assert.equal(box.group.visible, true); box.update({}, false); assert.equal(box.group.visible, false); box.update({variant: 'bare'}, true); assert.equal(box.group.visible, false);
  box.fallBack(); assert.equal(box.lit, false); assert.ok(meshes(box.group).every(({material}) => material instanceof THREE.MeshBasicMaterial && !material.customProgramCacheKey().includes('interior-light'))); listen(); box.set({open: .5, waiting: true}); box.update({}, true);
  freed.length = 0; box.dispose(); assert.ok(parts.every(({name}) => freed.includes(`${name} shape`) && freed.includes(`${name} material`)), freed.join()); assert.equal(box.group.children.length, 0);
  // The ship's textures are shared, and are not this box's to throw away.
  const map = new THREE.Texture(); let gone = 0; map.addEventListener('dispose', () => gone++); const again = createChessBox(THREE, {art: {surfaces: map}}); assert.equal(meshes(again.group).length, parts.length); again.fallBack(); again.dispose(); assert.equal(gone, 0);
});

test('chess is there for everyone, and off with ?chess=0 or without the ship', () => {
  for (const search of ['', '?chess=1', '?chess', '?ship=1', '?check&chess=1&ship=1']) assert.equal(chessSwitch(search), true, search);
  for (const search of ['?chess=0', '?ship=0', '?chess=1&ship=0', '?check&chess=0&ship=1']) assert.equal(chessSwitch(search), false, search);
});

/** Every module that comes along when this one is asked for. Imports of types ask for nothing. */
function comesWith(entry: string, found = new Set<string>()) {
  const path = resolve(import.meta.dirname, '..', entry); if (found.has(path) || path.includes('/vendor/')) return found; found.add(path);
  for (const [, clause, from] of readFileSync(path, 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)([^;]*?)from\s*'(\.[^']+)'/gms)) if (!/^\{(\s*type\s[^,}]+,?)+\s*\}\s*$/.test(clause)) comesWith(join(dirname(path), from), found);
  return found;
}
test('switched off the ship asks for no chess, and the box asks for none of the game', () => {
  const root = resolve(import.meta.dirname, '..'), chess = (entry: string) => [...comesWith(entry)].map(path => path.slice(root.length + 1)).filter(path => path.includes('chess')).sort();
  assert.ok(comesWith('public/space/ship/index.ts').size > 30, 'the ship was followed'); assert.ok(chess('public/space/chess/scene.ts').length > 3, 'and so would chess be');
  assert.deepEqual(chess('public/space/ship/index.ts'), []); assert.deepEqual(chess('public/app.ts'), []);
  assert.deepEqual(chess('public/space/ship/chess-box.ts'), ['public/space/ship/chess-box.ts', 'shared/lakeside-chess.ts']);
});

test('the panel names the chess set, before the seat it lies on',t=>{
  const named=(chess: typeof chessTarget | null)=>{
    const page=panelPage();
    const old=Object.getOwnPropertyDescriptor(globalThis,'document'), watcher=Object.getOwnPropertyDescriptor(globalThis,'ResizeObserver');
    Object.defineProperty(globalThis,'document',{configurable:true,value:page.document});
    Object.defineProperty(globalThis,'ResizeObserver',{configurable:true,value:class {observe(){} disconnect(){}}});
    try {
      const c=createShipActions(null,null,null,null,{saved:{},chess});
      c.sync(seat);
      const html=page.host.innerHTML;
      c.dispose();
      return [...html.matchAll(/data-ship-action="([^"]+)">([^<]*)</g)].map(([,id,text])=>[id,text]);
    } finally {
      for(const [key,was] of [['document',old],['ResizeObserver',watcher]] as const)
        if(was) Object.defineProperty(globalThis,key,was); else Reflect.deleteProperty(globalThis,key);
    }
  };
  const on=named(chessTarget),off=named(null),at=on.findIndex(([id])=>id==='chess');
  assert.deepEqual(on[at],['chess','Open the chess set']);
  assert.deepEqual(on[at+1],['seat','Sit at the windows']);
  assert.deepEqual(on.filter(([id])=>id!=='chess'),off);
  t.diagnostic(on.map(([,text])=>text).join(', '));
});

test('a page from before there was a chess set boards without its box', async t => {
  let asked = 0; const load = () => { asked++; return import('../public/space/ship/chess-box.ts'); };
  // Such a page may be left open for days, and loads the ship from the newer files.
  assert.equal(askForBox({}, load), null, 'an older view'); assert.equal(askForBox({hasChess: false}, load), null, 'switched off'); assert.equal(asked, 0);
  assert.ok((await askForBox({hasChess: true}, load))?.chessTarget); assert.equal(asked, 1);
  const warned = t.mock.method(console, 'warn', () => {}); assert.equal(await askForBox({hasChess: true}, () => Promise.reject(new Error('offline'))), null); assert.equal(warned.mock.callCount(), 1);
  // Whatever the ship asked of it by name would have to be there in the older page's copy too.
  const late = [...comesWith('public/space/ship/index.ts')]; assert.deepEqual(late.filter(path => /from\s*'[^']*\/view-settings\.ts'/.test(readFileSync(path, 'utf8'))), []);
});

test('a box whose file never comes keeps nobody off the ship', async t => {
  t.mock.timers.enable({apis: ['setTimeout']}); const warned = t.mock.method(console, 'warn', () => {}), here = {box: 'here'}; let got: unknown = 'nothing yet';
  void unlessLate(new Promise(() => {})).then(value => { got = value; });
  t.mock.timers.tick(PATIENCE - 1); await Promise.resolve(); await Promise.resolve(); assert.equal(got, 'nothing yet', 'it is waited for a little');
  t.mock.timers.tick(1); await new Promise(setImmediate); assert.equal(got, null); assert.equal(warned.mock.callCount(), 1);
  assert.equal(await unlessLate(Promise.resolve(here)), here); assert.equal(await unlessLate(null), null);
  t.mock.timers.tick(PATIENCE); assert.equal(warned.mock.callCount(), 1, 'one that came is not said to be late');
});

/** The least of a page that the ship's panel can be shown on. */
function panelPage() {
  const element=()=>({textContent:'',hidden:true,dataset:{} as Record<string,string>,style:{setProperty(){}},onclick:null as unknown,innerHTML:'',
    contains:()=>false,querySelector:(q: string): unknown=>q==='[role=status]'?element():null,replaceChildren(){},getBoundingClientRect:()=>({height:0})});
  const host=element();
  return {host,document:{activeElement:null,querySelector:(q: string)=>q==='#ship-actions'?host:q==='link[data-ship-css]'||q==='.scene-footer'?element():null}};
}
