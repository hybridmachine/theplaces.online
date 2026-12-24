import {meshOf} from './mesh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildOakRooms} from '../public/space/oak-rooms.ts';
import {isParticleMaterial, lanternBreath, particlePhase, PARTICLE_PERIOD} from '../public/space/oak-atmosphere.ts';
import {toThree} from '../public/space/geometry.ts';

const hit = (inside: ReturnType<typeof buildOakRooms>, point: readonly number[], dir: readonly number[], reach = 10) => {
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
  const lw = meshOf(joinery).geometry.attributes.light;
  let maxFire = 0;
  for (let i = 0; i < lw.count; i++) maxFire = Math.max(maxFire, lw.getZ(i));
  assert.ok(maxFire > .05, 'fire-channel weight populated near lanterns');

  // Dust motes exist in Great Fork when furnished, absent in bare mode.
  const motes = inside.scene.children.find(m => m.name === 'oak-motes');
  assert.ok(motes, 'Great Fork dust motes exist');
  assert.equal(bare.scene.children.find(m => m.name === 'oak-motes'), undefined, 'bare mode skips motes');

  // Daylight activates Great Fork motes; overcast clouds and night hide them.
  const clearSun = inside.setLight({calendar: {light: 1, elevation: .6, hour: 14}, weather: {cloud: 0, rain: 0}, motionSeconds: 1});
  assert.ok(clearSun > .9);
  assert.equal(motes.visible, true);
  const overcastSun = inside.setLight({calendar: {light: 1, elevation: .6, hour: 14}, weather: {cloud: 1, rain: 0}, motionSeconds: 1});
  assert.equal(overcastSun, 0, 'fully overcast sky extinguishes forkSun');
  assert.equal(motes.visible, false, 'motes hide when overcast removes the sun shaft');
  inside.setLight({calendar: {light: 0, elevation: -.2, hour: 23}, weather: {cloud: 0, rain: 0}, motionSeconds: 1});
  assert.equal(motes.visible, false);

  // Particle shader keeps bounded Float32 phase at 30 days, integer harmonics, and ordered smoothstep edges.
  const epoch30d = 30 * 86400;
  const pA = particlePhase(epoch30d), pB = particlePhase(epoch30d + 1 / 30);
  assert.ok(pA >= 0 && pA < 2 * Math.PI && pB >= 0 && pB < 2 * Math.PI);
  assert.notEqual(Math.fround(pA), Math.fround(pB), '30-day phase stays Float32-distinct across 30 fps frames');
  assert.ok(Math.abs(particlePhase(PARTICLE_PERIOD) - particlePhase(0)) < 1e-12, 'phase wraps cleanly at PARTICLE_PERIOD');
  const seedAttr = meshOf(motes).geometry.attributes.aSeed;
  for (let i = 0; i < seedAttr.count; i++) {
    assert.ok(Number.isInteger(seedAttr.getY(i)), 'particle harmonic is an exact integer for seamless wrap');
  }
  const mockShader = {uniforms: {} as Record<string, {value: unknown}>, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>'};
  const {material}=meshOf(motes);
  assert.ok(isParticleMaterial(material));
  material.onBeforeCompile(mockShader);
  assert.ok(mockShader.fragmentShader.includes('1.0 - smoothstep(0.012, 0.061, r2)'), 'halo smoothstep uses ordered edges');
  assert.ok(!mockShader.fragmentShader.includes('smoothstep(0.061, 0.012'), 'no reversed smoothstep edges');

  // Visit Canopy Garden (23) and High Bridge (24) to build fireflies.
  inside.update({surface: '23', position: [-13, 9]});
  inside.update({surface: '24', position: [-1, 9]});
  const flies = inside.scene.children.filter(m => m.name === 'oak-fireflies');
  assert.equal(flies.length, 2, 'garden and high bridge firefly layers built');

  // Fireflies hide in bright day, appear on dry dusk/night, hide in rain, hide on fallBack.
  inside.setLight({calendar: {light: 1, elevation: .6, hour: 14}, weather: {cloud: 0, rain: 0}, motionSeconds: 2});
  assert.ok(flies.every(m => !m.visible), 'fireflies hidden by day');
  inside.setLight({calendar: {light: .05, elevation: -.06, hour: 21}, weather: {cloud: 0, rain: 0}, motionSeconds: 2});
  assert.ok(flies.every(m => m.visible), 'fireflies glow on dry dusk/night');
  inside.setLight({calendar: {light: .05, elevation: -.06, hour: 21}, weather: {cloud: 0, rain: .7}, motionSeconds: 2});
  assert.ok(flies.every(m => !m.visible), 'fireflies shelter in rain');

  // Flat fallback suppresses particles cleanly.
  inside.setLight({calendar: {light: .05, elevation: -.06, hour: 21}, weather: {cloud: 0, rain: 0}, motionSeconds: 2});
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
