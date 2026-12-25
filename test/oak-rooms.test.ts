import {hasKey, required} from '../shared/guards.ts';
import {meshOf} from './mesh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {oakEye, oakRoute, stepOak, validOakPose, oakSurface, oakFittings, oakRooms, oakNames, upperFittings, canopyFittings, crownFittings} from '../shared/oak-rooms.ts';
import {buildOakRooms, pickOak} from '../public/space/oak-rooms.ts';

const entry = {place: 'treehouse', surface: '01', position: [4, -10.03], yaw: 0, pitch: .2};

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
  assert.ok(!validOakPose({...entry, position: [4, -11]}));
});

test('a 90 cm walker can circle Heartwood, reach both side doors and return when furnished or bare', () => {
  for (const skipped of [[], Object.keys(oakFittings)]) {
    const queue = [[4, -10]], seen = new Set();
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      for (const p of [[x + .25, y], [x - .25, y], [x, y + .25], [x, y - .25]]) {
        if (seen.has(String(p)) || !oakSurface(p, skipped, .45)) continue;
        seen.add(String(p));
        queue.push(p);
      }
    }
    for (const p of [[2, -7.5], [6, -7.5], [4, -6], [-3.5, 0], [0, 4], [3, 0], [5.5, -3], [4, -4.5],
      [-9,-6], [-13,-9.5], [10,1], [18,1], [18,-6], [12,-9], [7.25,-7.75], [4.5,-17.5],
      [-10,1], [-18.5,1], [-17,-5.5], [0,6.25]]) {
      assert.ok(seen.has(String(p)), 'unreachable ' + p);
    }
    for (const p of [[0, 0], [6.6, -.15], [-4.5, -6], [4, -10.5]]) assert.equal(oakSurface(p, skipped), null);
  }
});

test('taps stop at closed joinery, flight rails, the central shaft and the table', () => {
  const at = (position: number[]) => ({...entry, surface: '02', position});
  assert.deepEqual(oakRoute(entry, {point: [4, -4], height: 4.08}), [[4, -4]]);
  assert.equal(oakRoute(entry, {point: [4, -4], height: 7.32}), null);
  assert.equal(oakSurface([.65,-2.55]), null);
  assert.deepEqual(oakRoute(at([0,-4]), {point:[0,-2.3]}), [[0,-2.3]]);
  assert.equal(oakRoute(at([-3, 0]), {point: [3, 0]}), null);
  assert.equal(oakRoute(at([6.6, -3]), {point: [6.6, 3], height: 4.08}), null);
  const [x, y] = oakFittings.table;
  assert.equal(oakRoute(at([x, -4.5]), {point: [x, y]}), null);
  assert.deepEqual(oakRoute(at([x, -4.5]), {point: [x, y]}, ['table']), [[x, y]]);
});

test('the built shell receives vertex light, exposes a pickable door and has a flat fallback', () => {
  const rooms = buildOakRooms(THREE, {});
  const {scene} = rooms;
  assert.ok(rooms.lit);
  scene.updateMatrixWorld();
  const pick = (origin: readonly number[], dir: readonly number[]) => pickOak(new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...dir)).intersectObjects(scene.children)[0]);
  assert.equal(required(pick([4, 5.2, 9.95], [0, 0, 1]), 'pick result').heading, Math.PI);
  assert.ok(Math.abs(required(pick([4, 5.68, 4], [0, -1, 0])?.height, 'floor pick') - 4.08) < .001);
  scene.traverse(o => {
    if (!('isMesh' in o && o.isMesh)) return;
    const a = meshOf(o).geometry.attributes;
    assert.equal(a.position.count, a.light.count);
    assert.ok(a.position.array.every(Number.isFinite));
  });
  for (const open of [0, .5, 1]) {
    rooms.setDoor(open);
    scene.updateMatrixWorld();
    assert.equal(required(pick([4, 5.2, 9.95], [0, 0, 1]), 'pick result').heading, Math.PI);
  }
  // The three rises, both jambs and the throat retain head clearance.
  for (const x of [3.55, 4, 4.45]) for (let y = -10; y <= -4; y += .1) {
    const h = oakEye({position: [x, y], surface: '01'}, 0)[2];
    const ray = new THREE.Raycaster(new THREE.Vector3(x, h + .17, -y), new THREE.Vector3(0, 1, 0), 0, 2.03);
    assert.equal(ray.intersectObjects(scene.children).length, 0);
  }
  rooms.fallBack();
  assert.ok(!rooms.lit);
  rooms.dispose();
  const bare = buildOakRooms(THREE, {bare: true});
  assert.deepEqual(bare.skipped, [...Object.keys(oakFittings), ...Object.keys(upperFittings), ...Object.keys(canopyFittings), ...Object.keys(crownFittings)]);
  bare.dispose();
});

// Follow both circuits through the actual doors. The points include the
// dog-legs where an entrance falls on a different face of the next room.
const east = [[4,-4], [4.4,-4], [6.6,-3.25], [10.25,-3.25], [10.25,-1.8], [13.4,-1.8], [13.4,1], [14.5,1], [18,1],
  [18,-5.25], [12,-5.25], [12,-13.5], [8.5,-13.5], [8.5,-12.25], [7.25,-12.25], [7.25,-7.65], [4,-7.65], [4,-4]];
const west = [[-3,-4], [-4,-2.5], [-4.35,1], [-10,1], [-10,-1.8], [-14,-1.8], [-14,1], [-18,1], [-15,1], [-15,-1.8], [-17,-1.8],
  [-17,-9.25], [-12,-9.25], [-12,-8.4], [-9,-8.4], [-9,-6], [-8,-6], [-8,-3.8], [-3,-3.8]];
test('each lower opening leads to a matching cut and stair runs are free of fittings', () => {
  for (const room of oakRooms) { assert.ok(hasKey(oakNames, room.id)); assert.ok(oakNames[room.id]); }
  for (const room of oakRooms) {
    const [w, e, s, n] = room.bounds;
    for (const [edge, at, reverse, side] of [['north', n, 'south', 2], ['south', s, 'north', 3],
      ['west', w, 'east', 1], ['east', e, 'west', 0]] as const) {
      for (const [u, width, kind] of room[edge] ?? []) {
        if (kind) continue;
        const matching = oakRooms.filter(r => r.bounds[side] === at &&
          r[reverse]?.some(([c, span, joinery]) => !joinery && u === c && span === width));
        assert.equal(matching.length, 1, room.id + ' ' + edge);
        assert.ok(width >= 1.2);
      }
    }
  }
  for (const [x, y, ns] of [[-12, 1, true], [12, 1, true], [5, -13.75, false], [0, 7.9, false]] as const) {
    for (const [cx, cy, w, d] of Object.values(oakFittings)) {
      assert.ok(Math.abs(x - cx) >= w / 2 + (ns ? .78 : 3.5) ||
        Math.abs(y - cy) >= d / 2 + (ns ? 3.5 : .78), 'future flight at ' + [x, y]);
    }
  }
});

test('walk the lower boughs in either direction, with fittings or with them skipped', () => {
  for (const skipped of [[], Object.keys(oakFittings)]) {
    for (const path of [east, west]) for (const route of [path, path.toReversed()]) {
      let state = {...entry, position: route[0], surface: '02'};
      for (const point of route.slice(1)) {
        const from = state.position;
        assert.deepEqual(oakRoute(state, {point, height: 4.08}, skipped), [point], 'tap ' + from + ' to ' + point);
        const dx = point[0] - from[0], dy = point[1] - from[1], dist = Math.hypot(dx, dy);
        state.yaw = Math.atan2(dx, dy);
        const steps = Math.ceil(dist / .14);
        for (let i = 0; i < steps; i++) state = stepOak(state, {forward: 1}, dist / steps / 1.4, skipped);
        assert.ok(Math.hypot(state.position[0] - point[0], state.position[1] - point[1]) < .001);
        assert.ok(validOakPose(state, skipped));
      }
    }
  }
});
