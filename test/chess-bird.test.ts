import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {parseMove, square, type Square} from '../shared/chess/board.ts';
import {HOME, centreOf, diveEye, nestEye, onScreen, type Eye} from '../public/space/chess/camera.ts';
import {PLAIN} from '../public/space/chess/finish.ts';
import {HEIGHTS} from '../public/space/chess/pieces.ts';
import {createSwallow, hoverAt, swallowInSteps, type Talk} from '../public/space/chess/swallow.ts';

const ABOVE = nestEye(HOME, 1.6), SILENT: Talk | null = null;
const talk = (at: string | null, more: Partial<Talk> = {}): Talk => ({at: at === null ? null : square(at), arrow: null, squares: [], attacks: [], ...more});
function carved() {
  const swallow = createSwallow(THREE, {textures: PLAIN}), bird = swallow.group.getObjectByName('swallow'), arrow = swallow.group.getObjectByName('arrow'); assert.ok(bird instanceof THREE.Mesh && arrow instanceof THREE.Mesh);
  let now = 0; const uniforms = (arrow.material as THREE.ShaderMaterial).uniforms;
  const at = (ms: number, say: Talk | null, over: {eye?: Eye; reduced?: boolean; stands?(at: Square): boolean; seconds?: number; risen?: number} = {}) => { now += ms; swallow.frame(say, {eye: ABOVE, now, seconds: 5, reduced: false, stands: () => false, ...over}); return bird.position.toArray(); };
  return {swallow, bird, arrow, uniforms, at};
}
const near = (a: readonly number[], b: readonly number[], by = .06) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < by;

test('the swallow sits on the rim and flies to what it is talking about', () => {
  const {swallow, bird, at} = carved(), rim = at(0, SILENT); assert.ok(Math.abs(rim[2]) > 4.2, 'off every square'); assert.ok(near(at(5000, talk(null)), rim), 'and stays there while it speaks of no square');
  const there = hoverAt(square('c6'), [], ABOVE); assert.ok(near(at(0, talk('c6')), rim)); const half = at(450, talk('c6')); assert.ok(!near(half, rim, .5) && !near(half, there, .5)); assert.ok(near(at(450, talk('c6')), there));
  // Called away half-way, it turns from where it is.
  at(0, talk('g1')); const turned = at(300, talk('g1')); assert.ok(near(at(0, talk('b8')), turned, .01)); at(0, SILENT); assert.ok(near(at(2000, SILENT), rim));
  // With reduced motion it is simply there, and holds its wings still.
  assert.ok(near(at(0, talk('c6'), {reduced: true}), there)); const wings = [...bird.morphTargetInfluences ?? []]; at(100, talk('c6'), {reduced: true, seconds: 5.2}); assert.deepEqual(bird.morphTargetInfluences, wings); assert.ok(near(at(0, SILENT, {reduced: true}), rim));
  at(0, SILENT, {risen: 0}); assert.equal(bird.visible, false, 'nor is it there before the box has opened'); swallow.dispose();
});

test('it never covers the piece it talks about, nor fills the lens', () => {
  const views: Eye[] = [0, .9, 2.2, 3.14, -1.4].flatMap(turn => [.42, .84, 1.568].map(tilt => nestEye({turn, tilt, zoom: 1}, 1.6)));
  for (const eye of views) for (let square = 0; square < 64; square++) for (const others of [[], [27], [0, 7]]) {
    // The nearest that any of the bird comes to the foot and to the head of the piece, across the line of sight.
    const [x, y] = onScreen(eye, 1.6, hoverAt(square, others, eye)), [cx, , cz] = centreOf(square), unit = 1 / (Math.tan(eye.fov * Math.PI / 360) * 21);
    for (const high of [0, HEIGHTS[1]]) { const [px, py] = onScreen(eye, 1.6, [cx, high, cz]), apart = Math.hypot((x - px) * 1.6, y - py) / unit; assert.ok(apart > .5, `${square} ${high}: ${apart}`); }
  }
  const {bird, at, swallow} = carved(), eye = diveEye(square('e4'), 1, {yaw: 0, pitch: 0}); at(0, talk('e4')); at(1000, talk('e4'), {eye}); assert.equal(bird.visible, true);
  // The same way of looking, from just behind the bird.
  const way = eye.target.map((to, i) => to - eye.position[i]), [bx, by, bz] = bird.position.toArray(); at(0, talk('e4'), {eye: {...eye, position: [bx - way[0] * .3, by, bz - way[2] * .3], target: [bx + way[0], by, bz + way[2]]}}); assert.equal(bird.visible, false);
  swallow.dispose();
});

test('it takes the side that hides least of what it speaks of', () => {
  // How near on the screen the bird comes to the middle of a piece on the square, in widths of a square of the board.
  const apart = (eye: Eye, at: string, others: string[], hidden: string) => {
    const [x, y] = onScreen(eye, 1.6, hoverAt(square(at), others.map(square), eye)), [cx, , cz] = centreOf(square(hidden)), [px, py] = onScreen(eye, 1.6, [cx, HEIGHTS[1] / 2, cz]), unit = 1 / (Math.tan(eye.fov * Math.PI / 360) * 21);
    return Math.hypot((x - px) * 1.6, y - py) / unit;
  };
  for (const [at, ...others] of [['f3', 'g1', 'e5'], ['c3', 'b1', 'd5'], ['b5', 'f1', 'e8'], ['c7', 'b5', 'e8', 'a8']]) for (const turn of [0, 3.14]) { const eye = nestEye({turn, tilt: .84, zoom: 1}, 1.6); for (const other of others) assert.ok(apart(eye, at, others, other) > .75, `${at} hides ${other} by ${apart(eye, at, others, other)}`); }
});

test('the arrow goes from the piece to the square, and stops short of a piece there', () => {
  const {arrow, uniforms, at, swallow} = carved(), move = parseMove('c1g5'); at(0, talk('g5')); assert.equal(arrow.visible, false); at(0, talk('g5', {arrow: move})); assert.equal(arrow.visible, true); assert.ok(uniforms.grown.value < .1, 'it is drawn from the piece'); at(600, talk('g5', {arrow: move})); assert.equal(uniforms.grown.value, 1);
  const [cx, , cz] = centreOf(move.from), [gx, , gz] = centreOf(move.to), start = uniforms.start.value as THREE.Vector3, end = uniforms.end.value as THREE.Vector3; assert.ok(Math.hypot(start.x - cx, start.z - cz) < .35); assert.ok(Math.hypot(end.x - gx, end.z - gz) < .01);
  at(0, talk('g5', {arrow: move}), {stands: () => true}); const short = Math.hypot(end.x - gx, end.z - gz); assert.ok(short > .3 && short < .5, 'still on its square');
  const low = uniforms.rise.value as number; at(0, talk('f3', {arrow: parseMove('g1f3')}), {reduced: true}); assert.ok((uniforms.rise.value as number) > low, 'a knight goes over'); assert.equal(uniforms.grown.value, 1); at(0, SILENT); assert.equal(arrow.visible, false); swallow.dispose();
});

test('the line of attack lies flat and straight from the piece to what it attacks', () => {
  const {swallow, at} = carved(), line = swallow.group.getObjectByName('attack'); assert.ok(line instanceof THREE.Mesh); const {spans, grown} = (line.material as THREE.ShaderMaterial).uniforms as {spans: {value: THREE.Vector4[]}; grown: {value: number}};
  const drawn = () => spans.value.filter(({x, y, z, w}) => Math.hypot(z - x, w - y) > 1e-6).map(({x, y, z, w}) => [x, y, z, w]), move = parseMove('c1g5'), pin = talk('g5', {arrow: move, attacks: [{from: square('g5'), on: square('d8')}]}), isMan = (at: Square) => at === square('d8');
  at(0, talk('g5', {arrow: move})); assert.equal(line.visible, false, 'only for a reason about an attack'); at(0, SILENT); at(0, pin, {stands: isMan}); assert.equal(grown.value, 0, 'the move comes first'); at(450, pin, {stands: isMan}); assert.ok(grown.value < .01); at(450, pin, {stands: isMan}); assert.equal(grown.value, 1); assert.equal(line.visible, true);
  const [[x, z, toX, toZ], ...others] = drawn(), [gx, , gz] = centreOf(square('g5')), [dx, , dz] = centreOf(square('d8')); assert.equal(others.length, 0); assert.ok(Math.hypot(x - gx, z - gz) < .2); const short = Math.hypot(toX - dx, toZ - dz); assert.ok(short > .3 && short < .5, 'it stops at the foot of the piece');
  assert.ok(Math.abs((toX - x) * (dz - gz) - (toZ - z) * (dx - gx)) < 1e-6, 'and runs straight at it'); const high = line.geometry.getAttribute('position'); assert.ok(Array.from({length: high.count}, (_, i) => high.getY(i)).every(y => y > .003 && y < .03), 'over the marks, and flat on the board');
  // From a piece that stands there it starts at its foot, and a fork has as many as it attacks.
  at(0, talk('c7', {arrow: parseMove('b5c7'), attacks: [{from: square('c7'), on: square('e8')}, {from: square('c7'), on: square('a8')}]}), {stands: () => true, reduced: true}); assert.equal(drawn().length, 2); assert.equal(grown.value, 1, 'nothing moves with reduced motion'); assert.ok(Math.hypot(drawn()[0][0] - centreOf(square('c7'))[0], drawn()[0][1] - centreOf(square('c7'))[2]) > .3);
  at(0, SILENT); assert.equal(line.visible, false); swallow.warming = true; at(0, SILENT); assert.equal(line.visible, true, 'the graphics card gets it ready with the arrow'); assert.equal(line.castShadow, false); assert.ok((line.geometry.index?.count ?? 0) / 3 <= 200); swallow.dispose();
});

test('neither can be touched, and nothing of them is left behind', () => {
  const {swallow, bird, arrow, at} = carved(), line = swallow.group.getObjectByName('attack'); assert.ok(line instanceof THREE.Mesh && line.material instanceof THREE.Material); at(0, talk('e4', {arrow: parseMove('e2e4'), attacks: [{from: square('e4'), on: square('d5')}]})); swallow.group.updateMatrixWorld(true); const ray = new THREE.Raycaster(bird.position.clone().add(new THREE.Vector3(0, 3, 0)), new THREE.Vector3(0, -1, 0)); assert.equal(ray.intersectObject(swallow.group, true).length, 0);
  const gone = new Set<string>(); for (const [name, thing] of Object.entries({bird: bird.geometry, wood: bird.material, arrow: arrow.geometry, ink: arrow.material, line: line.geometry, coral: line.material})) thing.addEventListener('dispose', () => gone.add(name));
  const scene = new THREE.Scene(); scene.add(swallow.group); swallow.dispose(); assert.equal(scene.children.length, 0); assert.equal(gone.size, 6);
  let steps = 0; const slow = swallowInSteps(THREE, {textures: PLAIN}); while (!slow.next().done) steps++; assert.ok(steps > 5, 'it is carved a little at a time');
});
