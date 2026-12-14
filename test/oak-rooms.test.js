import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {oakEye, oakRoute, stepOak, validOakPose, oakSurface, oakFittings} from '../shared/oak-rooms.js';
import {buildOakRooms, pickOak} from '../public/space/oak-rooms.js';

const entry = {place: 'treehouse', surface: '01', position: [-3, -10.03], yaw: 0, pitch: .2};

test('three gentle rises precede both side doors and the throat to the Great Fork', () => {
  let s = entry;
  assert.equal(oakEye(s)[2], 5.2);
  for (let i = 0; i < 42; i++) {
    const next = stepOak(s, {forward: 1}, .1);
    assert.ok(validOakPose(next));
    assert.equal(next.pitch, entry.pitch);
    assert.ok(oakEye(next)[2] >= oakEye(s)[2] && oakEye(next)[2] - oakEye(s)[2] < .1);
    if (next.position[1] > -8.45) assert.ok(Math.abs(oakEye(next)[2] - 5.68) < 1e-8);
    s = next;
  }
  assert.equal(s.surface, '02');
  for (let i = 0; i < 42; i++) s = stepOak(s, {forward: -1}, .1);
  assert.equal(s.surface, '01');
  assert.ok(Math.abs(s.position[1] - entry.position[1]) < 1e-8);
  assert.ok(!validOakPose({...entry, surface: '02'}));
  assert.ok(!validOakPose({...entry, position: [-3, -11]}));
});

test('a 90 cm walker can circle Heartwood, reach both side doors and return when furnished or bare', () => {
  for (const skipped of [[], Object.keys(oakFittings)]) {
    const queue = [[-3, -10]], seen = new Set();
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      for (const p of [[x + .25, y], [x - .25, y], [x, y + .25], [x, y - .25]]) {
        if (seen.has(String(p)) || !oakSurface(p, skipped, .45)) continue;
        seen.add(String(p));
        queue.push(p);
      }
    }
    for (const p of [[-4.5, -7.5], [-1.5, -7.5], [-3, -6], [-3.5, 0], [0, 4], [3, 0], [5.25, -2], [3, -4.5]]) {
      assert.ok(seen.has(String(p)), 'unreachable ' + p);
    }
    for (const p of [[0, 0], [5.35, 1], [-4.5, -6], [-3, -10.5]]) assert.equal(oakSurface(p, skipped), null);
  }
});

test('taps stop at closed joinery, future flights, the central shaft and the table', () => {
  const at = position => ({...entry, surface: '02', position});
  assert.deepEqual(oakRoute(entry, {point: [-3, -4], height: 4.08}), [[-3, -4]]);
  assert.equal(oakRoute(entry, {point: [-3, -4], height: 7.32}), null);
  assert.equal(oakSurface([.65,-2.55]), null);
  assert.equal(oakRoute(at([0,-4]), {point:[0,-2.63]}), null);
  assert.equal(oakRoute(at([-3, 0]), {point: [3, 0]}), null);
  assert.equal(oakRoute(at([5.35, -2]), {point: [5.35, 4]}), null);
  const [x, y] = oakFittings.table;
  assert.equal(oakRoute(at([x, -4.5]), {point: [x, y]}), null);
  assert.deepEqual(oakRoute(at([x, -4.5]), {point: [x, y]}, ['table']), [[x, y]]);
});

test('the built shell receives vertex light, exposes a pickable door and has a flat fallback', () => {
  const rooms = buildOakRooms(THREE, {});
  const {scene} = rooms;
  assert.ok(rooms.lit);
  scene.updateMatrixWorld();
  const pick = (origin, dir) => pickOak(new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...dir)).intersectObjects(scene.children)[0]);
  assert.equal(pick([-3, 5.2, 9.95], [0, 0, 1]).heading, Math.PI);
  assert.ok(Math.abs(pick([-3, 5.68, 4], [0, -1, 0]).height - 4.08) < .001);
  scene.traverse(o => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes;
    assert.equal(a.position.count, a.light.count);
    assert.ok(a.position.array.every(Number.isFinite));
  });
  for (const open of [0, .5, 1]) {
    rooms.setDoor(open);
    scene.updateMatrixWorld();
    assert.equal(pick([-3, 5.2, 9.95], [0, 0, 1]).heading, Math.PI);
  }
  // The three rises, both jambs and the throat retain head clearance.
  for (const x of [-3.45, -3, -2.55]) for (let y = -10; y <= -4; y += .1) {
    const h = oakEye({position: [x, y], surface: '01'}, 0)[2];
    const ray = new THREE.Raycaster(new THREE.Vector3(x, h + .17, -y), new THREE.Vector3(0, 1, 0), 0, 2.03);
    assert.equal(ray.intersectObjects(scene.children).length, 0);
  }
  rooms.fallBack();
  assert.ok(!rooms.lit);
  rooms.dispose();
  const bare = buildOakRooms(THREE, {bare: true});
  assert.deepEqual(bare.skipped, Object.keys(oakFittings));
  bare.dispose();
});
