// The objects that lie in the yard: on the ground as it is drawn, in grass that makes room for them and grows back.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {clearing} from '../public/space/mementos/clearing.ts';
import {LEAST, catchLight, leastLight} from '../public/space/mementos/night.ts';
import {bakeMemento} from '../public/space/mementos/models.ts';
import {yardShelf} from '../public/space/mementos/yard.ts';
import {drawnGround} from '../public/space/scene/ground.ts';
import {LIGHT, lightLevels} from '../public/space/view-settings.ts';
import {buildScene} from '../public/space/scene/index.ts';
import {required} from '../shared/guards.ts';
import {LAKESIDE_DRESSING as D} from '../shared/lakeside-dressing.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import type {Spot} from '../shared/mementos.ts';
import {canRest} from '../shared/resting.ts';
import {viewConditions} from '../shared/world.ts';
import {stubArt} from './stub-art.ts';

// Cards of a height on a line, half a metre apart.
const field = (height: number, count = 9) => {
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), count), group = new THREE.Group(), m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) cards.setMatrixAt(i, m.makeRotationY(i).scale(new THREE.Vector3(.7, height, .7)).setPosition(i * .5, .2, -3));
  group.add(cards);
  const v = new THREE.Vector3();
  return {cards, group, all: () => [...cards.instanceMatrix.array], tall: () => Array.from({length: count}, (_, i) => { cards.getMatrixAt(i, m); return +v.setFromMatrixScale(m).y.toFixed(3); })};
};
const LIE = {bare: .3, from: .1, rise: .4};

test('grass gives way about a thing, lower the nearer it is, and grows back exactly', () => {
  const {group, all, tall} = field(.5), was = all(), clear = clearing(THREE, group, LIE), regrow = clear([1, 3]);
  assert.deepEqual(tall(), [.36, .16, 0, .16, .36, .5, .5, .5, .5]);
  regrow(); assert.deepEqual(all(), was);
  regrow(); assert.deepEqual(all(), was, 'and a second time does nothing');
  const {group: low, tall: heights} = field(.1); clearing(THREE, low, LIE)([1, 3]); assert.deepEqual(heights().slice(0, 5), [.1, .1, 0, .1, .1], 'short grass is left');
});

test('where two things lie close, grass stays down for whichever is left', () => {
  for (const firstGoes of [true, false]) {
    const {group, all, tall} = field(.5), was = all(), clear = clearing(THREE, group, LIE);
    const a = clear([1, 3]), alone = tall(), b = clear([1.5, 3]), both = tall();
    assert.deepEqual(both, [.36, .16, 0, 0, .16, .36, .5, .5, .5]);
    if (firstGoes) { a(); assert.deepEqual(tall(), [.5, .36, .16, 0, .16, .36, .5, .5, .5]); b(); }
    else { b(); assert.deepEqual(tall(), alone); a(); }
    assert.deepEqual(all(), was);
  }
});

test('only the cards that change are sent to be drawn', () => {
  const {group, cards} = field(.5), sent = cards.instanceMatrix.version;
  const clear = clearing(THREE, group, LIE); clear([100, 100]); assert.equal(cards.instanceMatrix.version, sent);
  clear([1, 3]); assert.ok(cards.instanceMatrix.version > sent); assert.equal(cards.instanceMatrix.updateRanges.length, 5);
});

const {parts} = buildScene(THREE, {space: S, dressing: D, art: stubArt()}), {terrain, cover} = parts;
const drawn = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, 50, -y), new THREE.Vector3(0, -1, 0)).intersectObject(terrain)[0].point.y;
terrain.updateMatrixWorld();

test('the ground read from its triangles is the ground a ray finds', () => {
  for (const [x, y] of [[11.3, 21.4], [-9.7, 21.9], [3.21, 5.87], [30.5, 12.2], [17.9, -3.4], [25.04, 18.96]]) assert.ok(Math.abs(drawnGround(terrain, [x, y]).height - drawn(x, y)) < 1e-4, `${x}, ${y}`);
});

test('a thing lies on the ground as it is drawn, on the bank as on the flat', () => {
  const shelf = yardShelf(THREE, {scene: new THREE.Scene(), terrain, cover}), stone = required(MEMENTOS.find(m => m.id === 'stone'), 'stone').home;
  const spots: Spot[] = [stone];
  for (let x = -13; x < 39; x += 1.7) for (let y = -14; y < 23; y += 1.7) if (canRest({place: 'yard', position: [x, y], yaw: 0})) spots.push({place: 'yard', position: [x, y], yaw: 0});
  assert.ok(spots.length > 200);
  for (const spot of spots) {
    const {height, normal} = required(shelf.seat, 'seat')(spot), [x, y] = spot.position;
    for (let k = 0; k < 8; k++) for (const r of [0, .1, .25]) {
      const dx = r * Math.sin(k * Math.PI / 4), dy = r * Math.cos(k * Math.PI / 4), over = height - (normal[0] * dx + normal[1] * dy) / normal[2] - drawnGround(terrain, [x + dx, y + dy]).height;
      assert.ok(over > -.0035 && over < .02, `${over} at ${x}, ${y}`);
    }
  }
  assert.ok(required(shelf.seat, 'seat')(stone).normal[2] < .9999, 'the bank slopes');
});

test('it is part of the yard, out of the way of a tap, and leaves nothing behind', () => {
  const scene = new THREE.Scene(), shelf = yardShelf(THREE, {scene, terrain, cover}), {home} = required(MEMENTOS.find(m => m.id === 'stone'), 'stone');
  const cards = cover.children.filter(o => o instanceof THREE.InstancedMesh), copies = cards.map(c => c.instanceMatrix.array.slice());
  // One yes or no: a list of what differs among so many numbers would take minutes to write.
  const asBefore = () => cards.every((c, i) => c.instanceMatrix.array.every((v, k) => v === copies[i][k]));
  const {height, normal} = required(shelf.seat, 'seat')(home), baked = bakeMemento(THREE, 'stone', home, height, normal), sparks = new THREE.MeshBasicMaterial();
  const remove = shelf.add(baked, home, sparks);
  assert.equal(asBefore(), false);
  const meshes: THREE.Mesh[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o); });
  assert.equal(meshes.length, 2); scene.updateMatrixWorld(true);
  // Right through it, to nothing: this scene holds no ground.
  const [x, y] = home.position; assert.deepEqual(new THREE.Raycaster(new THREE.Vector3(x, 5, -y), new THREE.Vector3(0, -1, 0)).intersectObject(scene, true), []);
  assert.ok(new THREE.Box3().setFromObject(scene).distanceToPoint(new THREE.Vector3(x, height, -y)) < .02, 'drawn where it lies');
  // Each eye leaves out what is far from it.
  const lod = scene.children[0]; assert.ok(lod instanceof THREE.LOD); const eye = new THREE.PerspectiveCamera();
  const seen = (far: number) => { eye.position.set(x + far, 1.6, -y); eye.updateMatrixWorld(); lod.update(eye); return lod.levels[0].object.visible; };
  assert.deepEqual([seen(1), seen(35), seen(45), seen(2)], [true, true, false, true]);
  remove(); assert.equal(scene.children.length, 0); assert.ok(asBefore());
  const freed: string[] = []; for (const m of meshes) [m.material].flat()[0].addEventListener('dispose', () => { freed.push(m.name); });
  required(shelf.dispose, 'dispose')(); assert.deepEqual(freed, ['memento'], 'the sparks are not the yard’s to free');
});

test('grass that could not all be cut is left as it was', () => {
  const {group, all} = field(.5), other = field(.5), was = all(), {cards} = other, whole = [...cards.instanceMatrix.array]; group.add(cards);
  const {setMatrixAt} = cards; let calls = 0;
  cards.setMatrixAt = function(i, m) { if (++calls === 3) throw new Error('lost'); setMatrixAt.call(this, i, m); };
  assert.throws(() => clearing(THREE, group, LIE)([1, 3]), /lost/); assert.deepEqual(all(), was); assert.deepEqual([...cards.instanceMatrix.array], whole);
  // And where the drawing itself can't be put into the scene.
  const mine = field(.5), before = mine.all(), scene = new THREE.Scene(), {home} = required(MEMENTOS.find(m => m.id === 'stone'), 'stone'), [x, y] = home.position;
  mine.group.traverse(o => { if (o instanceof THREE.InstancedMesh) { const m = new THREE.Matrix4(); for (let i = 0; i < o.count; i++) o.setMatrixAt(i, m.makeScale(.7, .5, .7).setPosition(x + i * .2, 0, -y)); } });
  const cut = mine.all(); assert.notDeepEqual(cut, before);
  scene.add = () => { throw new Error('no room'); };
  const shelf = yardShelf(THREE, {scene, terrain, cover: mine.group}), {height, normal} = required(shelf.seat, 'seat')(home);
  assert.throws(() => shelf.add(bakeMemento(THREE, 'stone', home, height, normal), home, new THREE.MeshBasicMaterial()), /no room/); assert.deepEqual(mine.all(), cut);
});

// How much light falls on something in the yard that faces so far up (0 down, 1 up), from the sky alone.
const bright = (hex: string) => { const {r, g, b} = new THREE.Color(hex); return .2126 * r + .7152 * g + .0722 * b; };
const skylight = (c: {light: number}, w: {cloud: number; rain: number}, up: number) => {
  const {blend, hemisphere} = lightLevels(c, w), mix = (night: string, day: string) => bright(night) + (bright(day) - bright(night)) * blend;
  return hemisphere * (mix(LIGHT.night.ground, LIGHT.day.ground) * (1 - up) + mix(LIGHT.night.sky, LIGHT.day.sky) * up);
};
test('there is a least light on a thing, which only the dark ever calls for', () => {
  let dim = Infinity, days = 0;
  for (let i = 0; i < 20000; i++) {
    const {calendar, weather} = viewConditions(0, i * 43217);
    for (const up of [0, .25, .5, .75, 1]) {
      const has = skylight(calendar, weather, up); if (up === 1) dim = Math.min(dim, has);
      if (calendar.elevation < .05) continue;
      days++; assert.ok(has > leastLight(up), `${has} by day, facing ${up}`);
    }
  }
  assert.ok(days > 1000); assert.ok(dim < leastLight(1) / 2, 'the darkest night has less than half of it');
  assert.ok(leastLight(1) > leastLight(.5) && leastLight(.5) > leastLight(0), 'it keeps its shape');
  assert.deepEqual([leastLight(0), leastLight(1)], [LEAST.below, LEAST.above]);
});

test('the body has it in the yard, and nothing else of its is changed', () => {
  const scene = new THREE.Scene(), shelf = yardShelf(THREE, {scene, terrain, cover}), {home} = required(MEMENTOS.find(m => m.id === 'stone'), 'stone'), {height, normal} = required(shelf.seat, 'seat')(home);
  const remove = shelf.add(bakeMemento(THREE, 'stone', home, height, normal), home, new THREE.MeshBasicMaterial()), fragments: string[] = [];
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshLambertMaterial)) return;
    const {vertexShader, fragmentShader, uniforms} = THREE.ShaderLib.lambert, shader = {vertexShader, fragmentShader, uniforms}, plain = new THREE.MeshLambertMaterial();
    Reflect.apply(o.material.onBeforeCompile, o.material, [shader, null]); fragments.push(shader.fragmentShader);
    assert.equal(shader.vertexShader, vertexShader); assert.notEqual(o.material.customProgramCacheKey(), plain.customProgramCacheKey(), 'compiled apart from the rest of the yard');
  });
  assert.equal(fragments.length, 1);
  for (const text of fragments) {
    assert.ok(text.includes(LEAST.above.toFixed(3)) && text.includes(LEAST.below.toFixed(3)));
    assert.ok(text.indexOf(LEAST.above.toFixed(3)) < text.indexOf('#include <opaque_fragment>') && text.indexOf('#include <fog_fragment>') > 0, 'under the fog, as all else is');
  }
  remove(); shelf.dispose?.();
  // It is patched while a frame is being drawn, where throwing would lose the whole view.
  const m = catchLight(new THREE.MeshLambertMaterial()), changed = {fragmentShader: 'void main(){}'};
  assert.doesNotThrow(() => Reflect.apply(m.onBeforeCompile, m, [changed, null])); assert.equal(changed.fragmentShader, 'void main(){}', 'a shader with no place for it is left alone');
});
