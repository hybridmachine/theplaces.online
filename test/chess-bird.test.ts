import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {parseMove, square, type Square} from '../shared/chess/board.ts';
import {HOME, centreOf, diveEye, nestEye, onScreen, type Eye} from '../public/space/chess/camera.ts';
import {PLAIN} from '../public/space/chess/finish.ts';
import {HEIGHTS} from '../public/space/chess/pieces.ts';
import {createSwallow, hoverAt, swallowInSteps, type Talk} from '../public/space/chess/swallow.ts';

const ABOVE = nestEye(HOME, 1.6), SILENT: Talk | null = null;
const talk = (at: string | null, more: Partial<Talk> = {}): Talk => ({at: at === null ? null : square(at), arrow: null, squares: [], ...more});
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

test('the arrow goes from the piece to the square, and stops short of a piece there', () => {
  const {arrow, uniforms, at, swallow} = carved(), move = parseMove('c1g5'); at(0, talk('g5')); assert.equal(arrow.visible, false); at(0, talk('g5', {arrow: move})); assert.equal(arrow.visible, true); assert.ok(uniforms.grown.value < .1, 'it is drawn from the piece'); at(600, talk('g5', {arrow: move})); assert.equal(uniforms.grown.value, 1);
  const [cx, , cz] = centreOf(move.from), [gx, , gz] = centreOf(move.to), start = uniforms.start.value as THREE.Vector3, end = uniforms.end.value as THREE.Vector3; assert.ok(Math.hypot(start.x - cx, start.z - cz) < .35); assert.ok(Math.hypot(end.x - gx, end.z - gz) < .01);
  at(0, talk('g5', {arrow: move}), {stands: () => true}); const short = Math.hypot(end.x - gx, end.z - gz); assert.ok(short > .3 && short < .5, 'still on its square');
  const low = uniforms.rise.value as number; at(0, talk('f3', {arrow: parseMove('g1f3')}), {reduced: true}); assert.ok((uniforms.rise.value as number) > low, 'a knight goes over'); assert.equal(uniforms.grown.value, 1); at(0, SILENT); assert.equal(arrow.visible, false); swallow.dispose();
});

test('neither can be touched, and nothing of them is left behind', () => {
  const {swallow, bird, arrow, at} = carved(); at(0, talk('e4', {arrow: parseMove('e2e4')})); swallow.group.updateMatrixWorld(true); const ray = new THREE.Raycaster(bird.position.clone().add(new THREE.Vector3(0, 3, 0)), new THREE.Vector3(0, -1, 0)); assert.equal(ray.intersectObject(swallow.group, true).length, 0);
  const gone = new Set<string>(); for (const [name, thing] of Object.entries({bird: bird.geometry, wood: bird.material, arrow: arrow.geometry, ink: arrow.material})) thing.addEventListener('dispose', () => gone.add(name));
  const scene = new THREE.Scene(); scene.add(swallow.group); swallow.dispose(); assert.equal(scene.children.length, 0); assert.equal(gone.size, 4);
  let steps = 0; const slow = swallowInSteps(THREE, {textures: PLAIN}); while (!slow.next().done) steps++; assert.ok(steps > 5, 'it is carved a little at a time');
});
