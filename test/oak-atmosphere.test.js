import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildOakRooms} from '../public/space/oak-rooms.js';
import {lanternBreath} from '../public/space/oak-atmosphere.js';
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

test('lanternBreath scales smoothly from day to dusk and stays deterministic when motion freezes', () => {
  const dayA = lanternBreath(0, 0);
  const duskA = lanternBreath(0, 1);
  const duskB = lanternBreath(2.1, 1);
  assert.ok(duskA > dayA * 4, 'dusk breath should strongly exceed daytime ember');
  assert.notEqual(duskA, duskB, 'advancing motionSeconds modulates breath');
  assert.equal(lanternBreath(1.5, .8), lanternBreath(1.5, .8), 'frozen motionSeconds stays constant');
});

test('Old Oak vertices carry fire-channel warmth and dusk/day particles respond deterministically', t => {
  const inside = buildOakRooms(THREE);
  const bare = buildOakRooms(THREE, {bare: true});
  t.after(() => { inside.dispose(); bare.dispose(); });

  // Fire-channel weight (light.z) is populated on lit room geometry.
  const joinery = inside.scene.children.find(m => m.userData.room === null && m.name === 'joinery');
  assert.ok(joinery, 'hall joinery exists');
  const lw = joinery.geometry.attributes.light;
  let maxFire = 0;
  for (let i = 0; i < lw.count; i++) maxFire = Math.max(maxFire, lw.getZ(i));
  assert.ok(maxFire > .05, 'fire-channel weight populated near lanterns');

  // Dust motes exist in Great Fork when furnished, absent in bare mode.
  const motes = inside.scene.children.find(m => m.name === 'oak-motes');
  assert.ok(motes, 'Great Fork dust motes exist');
  assert.equal(bare.scene.children.find(m => m.name === 'oak-motes'), undefined, 'bare mode skips motes');

  // Daylight activates Great Fork motes; night hides them.
  inside.setLight({calendar: {light: 1, elevation: .6, hour: 14}, weather: {rain: 0}, motionSeconds: 1});
  assert.equal(motes.visible, true);
  inside.setLight({calendar: {light: 0, elevation: -.2, hour: 23}, weather: {rain: 0}, motionSeconds: 1});
  assert.equal(motes.visible, false);

  // Visit Canopy Garden (23) and High Bridge (24) to build fireflies.
  inside.update({surface: '23', position: [-13, 9]});
  inside.update({surface: '24', position: [-1, 9]});
  const flies = inside.scene.children.filter(m => m.name === 'oak-fireflies');
  assert.equal(flies.length, 2, 'garden and high bridge firefly layers built');

  // Fireflies hide in bright day, appear on dry dusk/night, hide in rain, hide on fallBack.
  inside.setLight({calendar: {light: 1, elevation: .6, hour: 14}, weather: {rain: 0}, motionSeconds: 2});
  assert.ok(flies.every(m => !m.visible), 'fireflies hidden by day');
  inside.setLight({calendar: {light: .05, elevation: -.06, hour: 21}, weather: {rain: 0}, motionSeconds: 2});
  assert.ok(flies.every(m => m.visible), 'fireflies glow on dry dusk/night');
  inside.setLight({calendar: {light: .05, elevation: -.06, hour: 21}, weather: {rain: .7}, motionSeconds: 2});
  assert.ok(flies.every(m => !m.visible), 'fireflies shelter in rain');

  // Flat fallback suppresses particles cleanly.
  inside.setLight({calendar: {light: .05, elevation: -.06, hour: 21}, weather: {rain: 0}, motionSeconds: 2});
  inside.fallBack();
  assert.ok(flies.every(m => !m.visible), 'fireflies hidden in flat fallback');
  assert.equal(motes.visible, false, 'motes hidden in flat fallback');
});

test('Entrance Hall arrival craft (stained-glass roundel, height marks, peg rail) clears walking space and hides in bare mode', t => {
  const inside = buildOakRooms(THREE);
  const bare = buildOakRooms(THREE, {bare: true});
  t.after(() => { inside.dispose(); bare.dispose(); });

  inside.update({surface: '01', position: [4, -9.8]});
  bare.update({surface: '01', position: [4, -9.8]});

  // Stained-glass oak leaf lobe in the round transom hits glaze/bronze proud of the wall when furnished.
  const leafHit = hit(inside, [4.05, -10.1, 6.26], [0, -1, 0], .42)[0];
  const bareLeaf = hit(bare, [4.05, -10.1, 6.26], [0, -1, 0], .42)[0];
  assert.ok(leafHit && ['glaze', 'bronze', 'flame'].includes(leafHit.object.name), 'stained-glass oak leaf visible in 01 transom');
  assert.equal(bareLeaf?.object.name, 'joinery', 'bare mode omits stained-glass tracery');

  // West scarf hangs from the peg rail well outside the walker boundary (x <= 1.62).
  const scarfHit = hit(inside, [1.85, -10.01, 4.85], [-1, 0, 0], .36)[0];
  assert.equal(scarfHit?.object.name, 'linen', 'woven scarf hangs on west entrance bay');
  assert.ok(scarfHit.point.x < 1.64, 'scarf stays clear of walker envelope');
  const bareWest = hit(bare, [1.85, -10.01, 4.85], [-1, 0, 0], .36)[0];
  assert.equal(bareWest?.object.name, 'joinery', 'bare mode removes west arrival rail/scarf');

  // East family height marks sit cleanly inside the east bay.
  const markHit = hit(inside, [6.25, -9.95, 4.95], [1, 0, 0], .3)[0];
  assert.ok(markHit && markHit.point.x > 6.46, 'height marks stay flush inside east bay');
});
