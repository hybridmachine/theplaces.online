import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import type {Side} from '../shared/chess/board.ts';
import {BOX, HOME, centreOf, clampNest, diveEye, nestEye, onScreen, slotOf, type Eye, type Nest} from '../public/space/chess/camera.ts';
import {PLAIN, carvedMaterial} from '../public/space/chess/finish.ts';
import {LANTERNS} from '../public/space/chess/lanterns.ts';
import {createSandglasses, sandIn, type Time} from '../public/space/chess/sandglasses.ts';
import {createShine} from '../public/space/chess/weather.ts';
import {createPieces} from '../public/space/chess/pieces.ts';
import {createIsland} from '../public/space/chess/scene.ts';
import {chessTable} from '../public/space/chess/table.ts';
import {BoardView} from '../public/space/chess/view.ts';
import {StubElement} from './jigsaw-page.ts';
import {open} from './chess-page.ts';
import {browser, kept, table} from './chess-table.ts';

type Point = readonly [number, number, number];
const material = carvedMaterial(THREE, PLAIN, createShine(THREE)), HOUR = 600_000;
const time = (light: number, dark = light, running: Side | null = null): Time => ({left: [light * HOUR, dark * HOUR], whole: HOUR, running});
const make = () => {
  const glasses = createSandglasses(THREE, {material}), stand = (side: Side) => { const found = glasses.group.getObjectByName(side ? 'dark-glass' : 'light-glass'); assert.ok(found); return found; };
  const part = (name: string, within: THREE.Object3D = glasses.group) => { const mesh = within.getObjectByName(name); assert.ok(mesh instanceof THREE.Mesh && mesh.geometry instanceof THREE.BufferGeometry, name); return mesh; };
  const frame = (at: Time | null, eye: Eye, {now = 0, seconds = 0, reduced = true, risen = 1} = {}) => glasses.frame(at, {eye, now, seconds, reduced, risen});
  const both = (name: string) => ([0, 1] as const).map(side => part(name, stand(side)));
  return {glasses, frame, frames: both('frame'), sand: both('sand'), trickle: part('trickle'), get size() { return stand(0).scale.x; }};
};
const eyeAt = (turn: number, tilt = HOME.tilt, aspect = 1.3) => nestEye({turn, tilt, zoom: 1, timed: true}, aspect);

/** Everything on the box that the glasses must never cover, with a little of the room round it. */
const PLAIN_SIGHT: Point[] = [
  ...Array.from({length: 64}, (_, at) => centreOf(at)).flatMap(([x, , z]): Point[] => [[x, 0, z], [x - .5, 0, z - .5], [x + .5, 0, z - .5], [x - .5, 0, z + .5], [x + .5, 0, z + .5], [x, 1.5, z]]),
  ...Array.from({length: 8}, (_, i) => i - 3.5).flatMap((v): Point[] => [[v - .19, 0, 4.46], [v + .19, 0, 4.46], [-4.36, 0, v - .19], [-4.36, 0, v + .19]]),
  ...([0, 1] as const).flatMap(side => Array.from({length: 16}, (_, i) => slotOf(side, i))).flatMap(([x, y, z]): Point[] => [[x - .29, y, z], [x + .29, y, z], [x, y, z - .29], [x, y, z + .29], [x, y + 1.5, z]]),
  ...LANTERNS.flatMap(([x, y, z]): Point[] => [[x, y - .1, z], [x, y + .15, z], [x - .1, y, z], [x + .1, y, z], [x, y, z - .1], [x, y, z + .1]])
];
/** A box round each glass as it stands. */
function* covered(group: THREE.Object3D, frames: readonly THREE.Mesh<THREE.BufferGeometry>[], eye: Eye, points: readonly Point[]) {
  group.updateMatrixWorld(true); const v = new THREE.Vector3(), from = new THREE.Vector3(), ray = new THREE.Ray(), hit = new THREE.Vector3();
  for (const {geometry, matrixWorld} of group.visible ? frames : []) {
    const into = matrixWorld.clone().invert(); if (!geometry.boundingBox) geometry.computeBoundingBox(); const box = geometry.boundingBox ?? new THREE.Box3(); from.set(...eye.position).applyMatrix4(into);
    for (const point of points) { v.set(...point).applyMatrix4(into); const far = v.distanceTo(from); ray.set(from, v.sub(from).normalize()); if (ray.intersectBox(box, hit) !== null && hit.distanceTo(from) < far - 1e-6) yield point; }
  }
}

test('the glasses hide no square, letter, slot or lantern from the nest, at any size or turn', () => {
  const {glasses, frames, frame} = make(); let views = 0;
  // Turned one way and then back, since where they stand depends a little on where they stood.
  const turns = Array.from({length: 49}, (_, i) => i / 24 * Math.PI), round = [...turns, ...turns.toReversed()];
  for (const aspect of [.7, 1.3, 2.4]) for (const tilt of [.42, HOME.tilt, 1.2, Math.PI / 2]) for (const [zoom, at] of [[1, [0, 0]], [3.5, [-9, -9]], [3.5, [9, -9]], [3.5, [0, 9]]] satisfies [number, [number, number]][]) for (const turn of round) {
    const nest: Nest = clampNest({turn, tilt, zoom, at, timed: true}), eye = nestEye(nest, aspect); frame(time(.5), eye); views++;
    for (const [x, y, z] of covered(glasses.group, frames, eye, PLAIN_SIGHT)) assert.fail(`${[x, y, z].map(v => v.toFixed(2)).join()} is hidden from turn ${turn.toFixed(2)}, tilt ${tilt}, zoom ${zoom}`);
  }
  assert.ok(views > 4000); glasses.dispose();
});

test('nor anything on the box from beside a piece', () => {
  const {glasses, frames, frame} = make(), onBox = PLAIN_SIGHT.filter(([x, , z]) => Math.abs(x) <= BOX.x && Math.abs(z) <= BOX.z);
  for (const square of [0, 7, 27, 36, 56, 60, 63]) for (let yaw = 0; yaw < 6.3; yaw += .2) for (const pitch of [-.2, .4, 1.2]) {
    const eye = diveEye(square, 6, {yaw, pitch}); frame(time(.5), eye);
    for (const point of covered(glasses.group, frames, eye, onBox)) assert.fail(`${point.join()} is hidden from beside ${square}, yaw ${yaw.toFixed(1)}`);
  }
  glasses.dispose();
});

test('they change edges by shrinking away at one and growing at the other, and never stay where they would be in the way', () => {
  const it = make(), {glasses, frames, frame} = it, {group} = glasses; let now = 0;
  const look = (turn: number, more: object = {}) => { const eye = eyeAt(turn); frame(time(.5), eye, {now, reduced: false, ...more}); now += 16; return eye; };
  look(0); for (let i = 0; i < 60; i++) look(0); const [x, , z] = group.position.toArray(); assert.ok(z < -BOX.z && Math.abs(x) < 1e-6, 'beyond the far edge'); assert.equal(it.size, 1);
  // A slow turn: each step is a small one, and both edges are far ones at that turn.
  const sizes: number[] = []; for (let i = 0; i < 60; i++) { look(1.05); sizes.push(it.size); }
  assert.ok(sizes.some(size => size > 0 && size < 1)); assert.ok(sizes.every((size, i) => !i || Math.abs(size - sizes[i - 1]) < .2)); assert.equal(sizes.at(-1), 1); assert.ok(group.position.x < -BOX.x);
  // Swung right round between two frames, they are gone from the old edge at once.
  for (const turn of [0, Math.PI, Math.PI / 2, 4]) { const eye = look(turn); for (const point of covered(group, frames, eye, PLAIN_SIGHT)) assert.fail(`${point.join()} after a swing to ${turn}`); }
  look(Math.PI / 2, {reduced: true}); assert.equal(it.size, 1, 'under reduced motion they are simply there'); glasses.dispose();
});

test('yours is on the left as you look, and dark\'s on the right', () => {
  const {glasses, sand, frame} = make(), v = new THREE.Vector3();
  for (const turn of [0, 1, 2, 3, 4, 5]) {
    // Light has all its time and dark none, so the sand that lies high is light's.
    const eye = eyeAt(turn); frame(time(1, 0), eye); glasses.group.updateMatrixWorld(true);
    const [light, dark] = sand.map(({geometry, matrixWorld}) => { const p = geometry.getAttribute('position'), highest = new THREE.Vector3(0, -9, 0); for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(matrixWorld).y > highest.y) highest.copy(v); return highest; });
    assert.ok(light.y > dark.y + .2, `turn ${turn}`); assert.ok(onScreen(eye, 1, [light.x, light.y, light.z])[0] < onScreen(eye, 1, [dark.x, dark.y, dark.z])[0] - .1, `turn ${turn}`);
  }
  glasses.dispose();
});

test('the sand is a true share of the time left, however the glass is shaped', () => {
  const volume = (profile: readonly (readonly [number, number])[]) => Math.abs(profile.slice(1).reduce((sum, [r, y], i) => { const [s, x] = profile[i]; return sum + (y - x) * (r * r + r * s + s * s) / 3; }, 0));
  // Closed by the level it starts from, which has no height and so adds nothing.
  const whole = volume(sandIn('upper', 1)); let last = Infinity;
  for (let share = 1; share >= 0; share -= .05) {
    const [over, under] = [volume(sandIn('upper', share)), volume(sandIn('lower', 1 - share))];
    assert.ok(Math.abs(over / whole - share) < .025, `${share.toFixed(2)} left: ${(over / whole).toFixed(3)}`); assert.ok(Math.abs(under / whole - (1 - share)) < .035, `${(1 - share).toFixed(2)} fallen: ${(under / whole).toFixed(3)}`); assert.ok(over < last); last = over;
  }
  // The last tenth can still be told from nothing.
  const high = Math.max(...sandIn('upper', .1).map(([, y]) => y)) - Math.min(...sandIn('upper', .1).map(([, y]) => y)); assert.ok(high > .1, `${high}`);
});

test('only the side whose clock runs has sand falling, and it stands still when the clock does', () => {
  const {glasses, sand, trickle, frame} = make(), eye = eyeAt(0), shape = (meshes: readonly THREE.Mesh<THREE.BufferGeometry>[]) => meshes.flatMap(({geometry}) => Array.from(geometry.getAttribute('position').array));
  frame(time(.5), eye); assert.equal(trickle.visible, false); const still = shape(sand); frame(time(.5), eye, {now: 5000, seconds: 5}); assert.deepEqual(shape(sand), still);
  frame(time(.5, .5, 0), eye); assert.equal(trickle.visible, true); assert.ok(trickle.position.x < 0); const at = trickle.position.y; frame(time(.5, .5, 0), eye, {seconds: .1}); assert.notEqual(trickle.position.y, at); frame(time(.5, .5, 1), eye); assert.ok(trickle.position.x > 0);
  frame(time(.4, .5, 1), eye); const moved = shape(sand).filter((v, i) => v !== still[i]).length; assert.ok(moved > 0); frame(time(0, .5, 0), eye); assert.equal(trickle.visible, false, 'nothing is left to fall');
  const count = shape(sand).length; assert.ok(shape(sand).every(Number.isFinite)); assert.equal(count, still.length); glasses.dispose();
});

test('an untimed game has none, and none can be tapped', () => {
  const {glasses, frame} = make(), eye = eyeAt(0); frame(null, eye); assert.equal(glasses.group.visible, false);
  frame(time(1), eye); assert.equal(glasses.group.visible, true); glasses.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(-2.5, 9, -BOX.z - .3), new THREE.Vector3(0, -1, 0)); assert.deepEqual(ray.intersectObject(glasses.group, true), []);
  frame(null, eye); assert.equal(glasses.group.visible, false); glasses.dispose();
});

test('they rise with the pieces, wear what the box wears, cast nothing and stay within their triangles', t => {
  const it = make(), {glasses, frame, frames, sand, trickle} = it, eye = eyeAt(0); frame(time(1), eye, {risen: 0}); assert.equal(glasses.group.visible, false); frame(time(1), eye, {risen: .5}); assert.ok(it.size > 0 && it.size < 1); frame(time(1), eye); assert.equal(it.size, 1);
  for (const mesh of [...frames, ...sand, trickle]) { assert.equal(mesh.material, material); assert.equal(mesh.castShadow, false); }
  t.diagnostic(`${glasses.triangles} triangles in ${frames.length + sand.length + 1} draw calls`); assert.ok(glasses.triangles <= 3400, `${glasses.triangles}`); glasses.dispose();
});

test('a timed game has its glasses in the view, and an untimed one is as large as ever', () => {
  const {glasses, frames, frame} = make(), v = new THREE.Vector3();
  for (const aspect of [.7, 1.3, 1.6, 2.4]) for (let turn = 0; turn < 6.3; turn += .1) for (const tilt of [.42, HOME.tilt, 1.57]) {
    const eye = nestEye({turn, tilt, zoom: 1, timed: true}, aspect); frame(time(1), eye); glasses.group.updateMatrixWorld(true);
    for (const {geometry, matrixWorld} of frames) for (let i = 0; i < geometry.getAttribute('position').count; i += 3) { v.fromBufferAttribute(geometry.getAttribute('position'), i).applyMatrix4(matrixWorld); const [x, y] = onScreen(eye, aspect, [v.x, v.y, v.z]); assert.ok(Math.abs(x) < 1.02 && Math.abs(y) < 1.02, `${x.toFixed(2)}, ${y.toFixed(2)} at turn ${turn.toFixed(1)}, tilt ${tilt}, ${aspect}`); }
    assert.ok(nestEye({turn, tilt, zoom: 1}, aspect).fov <= eye.fov + .2, `${turn} ${tilt} ${aspect}`);
  }
  // Nothing jumps as the view is turned.
  let last = nestEye({turn: 0, tilt: HOME.tilt, zoom: 1, timed: true}, 1.3).fov; for (let turn = 0; turn < 6.3; turn += .01) { const {fov} = nestEye({turn, tilt: HOME.tilt, zoom: 1, timed: true}, 1.3); assert.ok(Math.abs(fov - last) < .25, `${turn}: ${fov - last}`); last = fov; }
  glasses.dispose();
});

/** A whole board with a game going on at it, and nothing really drawn. */
function set(t: TestContext, minutes: 0 | 10, {broken = false, none = false} = {}) {
  const {page} = open(), it = table({storage: browser(kept('e2e4 e7e5', minutes ? {minutes, left: [HOUR / 2, HOUR]} : {})), slow: true, changed: () => board.follow()}), island = createIsland(THREE, {tier: 'plain', textures: PLAIN}), pieces = createPieces(THREE, {textures: PLAIN}), view = new BoardView({reduced: true}), glasses = none ? null : createSandglasses(THREE, island);
  if (glasses && broken) glasses.frame = () => { throw new Error('no glass'); };
  if (glasses) island.scene.add(glasses.group);
  const surface = Object.assign(new EventTarget(), {ownerDocument: page, style: {cursor: ''}, setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({left: 0, top: 0}), matches: () => false, focus() {}}), root = Object.assign(page.createElement('section'), {id: 'chess-panel'});
  const board = chessTable(THREE, {play: it.play, view, surface, panel: root, island, pieces, glasses, now: () => it.time, say() {}, leave() {}, room: () => ({left: 0, top: 0, right: 800, bottom: 600})});
  t.after(() => { board.dispose(); glasses?.dispose(); pieces.dispose(); island.dispose(); }); board.fit(800, 600); let drawn = 0;
  const [room] = root.children; assert.ok(room instanceof StubElement);
  return {it, board, glasses, view, room, draw() { board.draw({render() { drawn++; }}, 40); return drawn; }};
}

test('they come and go with the figures of the clocks, and the view makes room for them', t => {
  const b = set(t, 10), fov = () => b.view.eye(0).fov, small = fov(); b.draw(); assert.equal(b.glasses?.group.visible, false, 'the game has not gone on yet'); assert.equal(b.board.timed, false); assert.equal(b.room.className, 'chess-room');
  b.it.play.carryOn(); b.draw(); assert.equal(b.glasses?.group.visible, true); assert.equal(b.board.timed, true); assert.equal(b.room.className, 'chess-room timed'); assert.notEqual(fov(), small);
  assert.equal(b.glasses?.group.getObjectByName('trickle')?.visible, true); b.it.play.hold('hidden', true); b.draw(); assert.equal(b.glasses?.group.getObjectByName('trickle')?.visible, false);
  b.it.play.hold('hidden', false); b.it.play.resign(); b.draw(); assert.equal(b.glasses?.group.visible, true, 'as the figures do, they stay to the end'); b.it.play.begin({opponent: 'cook', minutes: 0, warnings: false}); b.draw(); assert.equal(b.glasses?.group.visible, false); assert.equal(fov(), small);
  const left = set(t, 10); left.it.play.carryOn(); const large = left.view.eye(0).fov; left.it.play.leave(); assert.equal(left.view.eye(0).fov, large, 'the way out begins from the same picture');
  const calm = set(t, 0); calm.it.play.carryOn(); calm.draw(); assert.equal(calm.glasses?.group.visible, false); assert.equal(calm.room.className, 'chess-room');
});

test('without them the clocks still have their figures and the game goes on', t => {
  const warn = t.mock.method(console, 'warn', () => {});
  for (const b of [set(t, 10, {none: true}), set(t, 10, {broken: true})]) {
    b.it.play.carryOn(); assert.equal(b.draw(), 1); assert.equal(b.draw(), 2); assert.equal(b.board.timed, false); assert.equal(b.room.className, 'chess-room'); assert.equal(b.glasses?.group.parent ?? null, null); b.it.move('g1f3'); assert.equal(b.it.play.phase, 'thinking'); b.draw(); assert.deepEqual(b.it.failures, []);
  }
  assert.equal(warn.mock.callCount(), 1);
});
