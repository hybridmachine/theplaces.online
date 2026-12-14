import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {oakRooms, oakFittings, FORK} from '../shared/oak-rooms.js';
import {buildOakRooms} from '../public/space/oak-rooms.js';
import {toThree} from '../public/space/geometry.js';

const hits = (inside, point, direction, reach = 80) => {
  inside.scene.updateMatrixWorld();
  const r = new THREE.Raycaster(new THREE.Vector3(...toThree(point)), new THREE.Vector3(...toThree(direction)).normalize(), 0, reach);
  return r.intersectObjects(inside.scene.children).filter(h => h.object.visible);
};
const at = (inside, position, surface) => inside.update({place: 'treehouse', position, surface});
test('distant branches are deferred, built once, shaded and disposed with the hall', () => {
  const inside = buildOakRooms(THREE);
  assert.equal(inside.visible('08'), false);
  const entry = inside.scene.children.length;
  at(inside, [-3, -10], '01');
  assert.ok(inside.visible('02') && !inside.visible('08'));
  assert.ok(inside.scene.children.length > entry);
  const tour = () => {
    for (const room of oakRooms) {
      const [w,e,s,n] = room.bounds;
      at(inside, [(w + e) / 2, (s + n) / 2], room.id);
      assert.ok(inside.visible(room.id));
    }
  };
  tour();
  const seen = new Set(inside.scene.children);
  tour();
  assert.deepEqual(new Set(inside.scene.children), seen);
  const disposed = new Set();
  for (const mesh of seen) {
    const {position, light, spill} = mesh.geometry.attributes;
    assert.equal(position.count, light.count);
    assert.equal(position.count, spill.count);
    assert.ok(position.array.every(Number.isFinite));
    mesh.geometry.addEventListener('dispose', () => disposed.add(mesh));
  }
  inside.dispose();
  assert.deepEqual(disposed, seen);
});
test('each solid footprint stands on visible flooring and disappears in bare mode', () => {
  const inside = buildOakRooms(THREE), bare = buildOakRooms(THREE, {bare: true});
  bare.fallBack();
  for (const [id,[x, y]] of Object.entries(oakFittings)) {
    const room = oakRooms.find(({bounds:[w,e,s,n]}) => w < x && e > x && s < y && n > y);
    for (const view of [inside, bare]) {
      at(view, [x, y], room.id);
      const hit = hits(view, [x, y, FORK + 2.21], [0, 0, -1])[0];
      assert.ok(hit && (view === bare ? hit.object.name === 'oak-floor' : hit.object.name !== 'oak-floor'), id);
    }
  }
  assert.ok(bare.scene.children.every(mesh => mesh.material.customProgramCacheKey().indexOf('interior-light') === -1));
  inside.dispose(); bare.dispose();
});
test('the nest and eastern and southern outlooks have clear apertures above solid sills', () => {
  const inside = buildOakRooms(THREE);
  for (const [id,x,y,z,u,v] of [['08',18,-6.5,5.48,0,-1],['07',20,1,5.68,1,0],['11',4.5,-14,5.68,0,-1]]) {
    at(inside, [x-u, y-v], id);
    for (const across of [-.7, 0, .7]) {
      const p = [x-u + across*v, y-v - across*u];
      assert.equal(hits(inside,[...p,z],[u,v,0],1.01).length, 0, id);
      assert.ok(hits(inside,[...p,4.5],[u,v,0],1.01).length, id);
    }
  }
  inside.dispose();
});

test('jambs stay beyond the near plane from the closest legal positions', () => {
  const inside = buildOakRooms(THREE);
  for (const [room, point, dir] of [
    ['08', [17.035, -6.27], [0,-1,0]], ['05', [13.77,.335], [1,0,0]], ['11', [3.836,-12.23], [0,1,0]]
  ]) {
    at(inside, point, room);
    const hit = hits(inside, [...point,FORK + 1.6],dir)[0];
    assert.ok(hit.distance > .1 && hit.distance < .2, room + ' jamb at ' + hit.distance);
  }
  inside.dispose();
});
