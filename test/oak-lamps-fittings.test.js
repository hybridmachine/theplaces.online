import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildOakRooms} from '../public/space/oak-rooms.js';
import {roomLamp, connectorLintel, acornFinial} from '../public/space/oak-lamps.js';
import {hallShelves, hallChair, kitchenCeiling, rainChain} from '../public/space/oak-fittings.js';
import {FORK, GALLERY, oakFittings, upperFittings} from '../shared/oak-rooms.js';
import {toThree} from '../public/space/geometry.js';

const hit = (inside, point, dir, reach = 10) => {
  inside.scene.updateMatrixWorld();
  const ray = new THREE.Raycaster(
    new THREE.Vector3(...toThree(point)),
    new THREE.Vector3(...toThree(dir)).normalize(),
    0, reach,
  );
  return ray.intersectObjects(inside.scene.children).filter(h => h.object.visible);
};

test('roomLamp builds all six bespoke lantern families within overhead clearance', () => {
  for (const roomId of ['03', '05', '06', '10', '13', '17']) {
    const meshes = [];
    const kit = {
      THREE,
      lit(g, c, name = 'joinery') { meshes.push({g, name}); },
      box(x, y, z, w, d, h, c, name) {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(x, z, -y);
        meshes.push({g, name: name ?? 'joinery'});
      },
      rod(pts, c, name) {
        const g = new THREE.BufferGeometry();
        const verts = pts.flatMap(([x, y, z]) => [x, z, -y]);
        g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        meshes.push({g, name: name ?? 'joinery'});
      },
    };
    const base = FORK, lampZ = base + 2.55, ceilingZ = base + 2.92;
    roomLamp(kit, roomId, [0, 0, lampZ], ceilingZ);
    assert.ok(meshes.some(m => m.name === 'flame'), roomId + ' has warm flame core');
    assert.ok(meshes.some(m => m.name === 'bronze'), roomId + ' has sculpted bronze metalwork');
    for (const {g} of meshes) {
      g.computeBoundingBox();
      assert.ok(g.boundingBox.min.y >= base + 2.205, roomId + ' clears 2.205 m headroom');
      assert.ok(g.boundingBox.max.y <= ceilingZ - .001, roomId + ' stays below ceiling');
      g.dispose();
    }
  }
});

test('connectorLintel and acornFinial stay clear of parent planes', () => {
  const strokes = [];
  const rod = (pts, c, name) => strokes.push({pts, name});
  const p = (u, z, d) => [u, d, z];
  for (const id of ['03', '05', '06', '12', '13', '22', '20']) {
    strokes.length = 0;
    connectorLintel({rod}, id, p, 1.2, FORK + 2.28);
    assert.ok(strokes.length >= 3, id + ' builds keystone + emblem');
    for (const {pts} of strokes) {
      for (const [, y] of pts) assert.ok(y >= .155, id + ' stays proud of lintel front face at 0.15');
    }
  }
  const boxes = [];
  acornFinial({
    THREE,
    lit(g) { g.computeBoundingBox(); boxes.push(g.boundingBox.clone()); g.dispose(); },
    box() {},
    rod() {},
  }, [0, 0, 5]);
  assert.equal(boxes.length, 3);
  for (const b of boxes) assert.ok(b.min.y >= 5.002, 'acorn finial clears newel top cap');
});

test('Great Fork shelves and chair upgrade within exact footprints and hide in bare mode', t => {
  const inside = buildOakRooms(THREE), bare = buildOakRooms(THREE, {bare: true});
  t.after(() => { inside.dispose(); bare.dispose(); });
  inside.update({surface: '02', position: [-3.5, -1]});
  bare.update({surface: '02', position: [-3.5, -1]});

  // Upgraded hallChair has upholstered linen seat cushion.
  const [cx, cy] = oakFittings.chair;
  const seat = hit(inside, [cx, cy, FORK + 1.1], [0, 0, -1], 1.2)[0];
  assert.equal(seat?.object.name, 'linen', 'hallChair has upholstered linen cushion');
  const bareChair = hit(bare, [cx, cy, FORK + 1.1], [0, 0, -1], 1.2)[0];
  assert.equal(bareChair?.object.name, 'oak-floor', 'bare mode omits hallChair');

  // Upgraded hallShelves has varied paper bindings and glazed jar.
  const [sx, sy] = oakFittings.shelves;
  const books = hit(inside, [sx + .45, sy - .55, FORK + 1.05], [-1, 0, 0], .8)[0];
  assert.ok(books && ['paper', 'bronze', 'glaze', 'joinery'].includes(books.object.name));
  const jar = hit(inside, [sx + .45, sy - .14, FORK + 1.38], [-1, 0, 0], .8)[0];
  assert.equal(jar?.object.name, 'glaze', 'hallShelves includes celadon ceramic jar');

  // Standalone footprint checks: every vertex stays strictly inside authored bounds.
  for (const [label, fn, fp] of [
    ['hallShelves', hallShelves, oakFittings.shelves],
    ['hallChair', hallChair, oakFittings.chair],
  ]) {
    const [fx, fy, fw, fd] = fp;
    const boxes = [];
    const kit = {
      THREE,
      lit(g) { g.computeBoundingBox(); boxes.push(g.boundingBox.clone()); g.dispose(); },
      box(x, y, z, w, d, h) {
        const g = new THREE.BoxGeometry(w, h, d).translate(x, z, -y);
        g.computeBoundingBox(); boxes.push(g.boundingBox.clone()); g.dispose();
      },
      rod(pts) {
        for (const [x, y, z, r = 0] of pts) {
          boxes.push(new THREE.Box3(
            new THREE.Vector3(x - r, z - r, -y - r),
            new THREE.Vector3(x + r, z + r, -y + r),
          ));
        }
      },
    };
    fn(kit, fp, FORK);
    for (const b of boxes) {
      assert.ok(b.min.x >= fx - fw / 2 - .002 && b.max.x <= fx + fw / 2 + .002, label + ' X inside footprint');
      assert.ok(-b.max.z >= fy - fd / 2 - .002 && -b.min.z <= fy + fd / 2 + .002, label + ' Y inside footprint');
    }
  }
});

test('Little Kitchen ceiling rack and Rain Room rain chain with animated ripples respond to rain', t => {
  const inside = buildOakRooms(THREE);
  t.after(() => inside.dispose());

  // Visit Kitchen (03) and check overhead copper pot rack clears 2.28 m.
  inside.update({surface: '03', position: [-8.15, -6]});
  const potHit = hit(inside, [-8.15, -6, FORK + 2.25], [0, 0, 1], .8)[0];
  assert.equal(potHit?.object.name, 'bronze', 'copper pan hangs from kitchen pot rack');
  assert.ok(potHit.point.y >= FORK + 2.30, 'kitchen pot rack clears walking headroom');

  // Visit Rain Room (12) and verify copper rain chain and animated ripples.
  const [rx, ry] = upperFittings.rain;
  inside.update({surface: '12', position: [rx, ry + 1.2]});
  const chainHit = hit(inside, [rx, ry + .4, GALLERY + 2.25], [0, -1, 0], .8)[0];
  assert.equal(chainHit?.object.name, 'bronze', 'copper rain chain descends from ceiling');

  // Pool raycast points remain unobstructed, and animated ripples toggle with weather.rain.
  const ripples = inside.scene.children.filter(m => m.userData.room === '12' && m.name === 'glaze' && m.position.lengthSq() > 0);
  assert.equal(ripples.length, 3, 'three animated ripple rings built in Rain Room');
  inside.setLight({calendar: {light: 1}, weather: {rain: 0}, motionSeconds: 1});
  assert.ok(ripples.every(m => !m.visible), 'ripples hidden when dry');
  inside.setLight({calendar: {light: .6}, weather: {rain: .7}, motionSeconds: 1});
  assert.ok(ripples.every(m => m.visible), 'ripples appear during rain');
  const scaleA = ripples[0].scale.x;
  inside.setLight({calendar: {light: .6}, weather: {rain: .7}, motionSeconds: 1.4});
  assert.notEqual(ripples[0].scale.x, scaleA, 'ripples expand smoothly as motionSeconds advances');

  // Reduced motion: changing nonzero rain at frozen motionSeconds keeps ring scales identical.
  inside.setLight({calendar: {light: .6}, weather: {rain: .2}, motionSeconds: 92503});
  const frozenScales = ripples.map(m => [m.scale.x, m.scale.z]);
  inside.setLight({calendar: {light: .6}, weather: {rain: .9}, motionSeconds: 92503});
  assert.deepEqual(ripples.map(m => [m.scale.x, m.scale.z]), frozenScales, 'rain intensity alone never moves frozen ripples');

  // Flat fallback: dry rings remain hidden after fallBack(), room revisit, and next setLight().
  inside.setLight({calendar: {light: 1}, weather: {rain: 0}, motionSeconds: 2});
  assert.ok(ripples.every(m => !m.visible));
  inside.fallBack();
  inside.update({surface: '10', position: [5, -13.5]});
  inside.update({surface: '12', position: [rx, ry + 1.2]});
  inside.setLight({calendar: {light: 1}, weather: {rain: 0}, motionSeconds: 3});
  assert.ok(ripples.every(m => !m.visible), 'dry ripples stay hidden after fallBack and room revisit');
  inside.setLight({calendar: {light: .6}, weather: {rain: .8}, motionSeconds: 4});
  assert.ok(ripples.every(m => !m.visible), 'ripple overlays remain hidden throughout flat fallback');
});
