import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {Board, KING, QUEEN, START, square, type Kind} from '../shared/chess/board.ts';
import {HOME, between, blocking, centreOf, clampNest, diveEye, nestEye, slotOf, type Eye, type Nest} from '../public/space/chess/camera.ts';
import {HEIGHTS} from '../public/space/chess/pieces.ts';

const SCREENS = [[1280, 800], [390, 844], [844, 390]] as const, KINDS: Kind[] = [1, 2, 3, 4, 5, 6];
const cameraAt = ({position, target, fov}: Eye, aspect: number) => {
  const camera = new THREE.PerspectiveCamera(fov, aspect, .05, 400);
  camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld();
  return camera;
};
// How far each kind's foot reaches from the middle.
const FEET: Record<Kind, number> = {1: .285, 2: .325, 3: .31, 4: .325, 5: .345, 6: .36};
const LOOKS = [-3, -1.2, 0, .8, 2.4, 9].flatMap(yaw => [-4, -.3, 0, .6, 5].map(pitch => ({yaw, pitch})));
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]);

test('the corners are right', () => {
  assert.deepEqual(centreOf(0), [-3.5, 0, 3.5]);
  assert.deepEqual(centreOf(square('h1')), [3.5, 0, 3.5]);
  assert.deepEqual(centreOf(63), [3.5, 0, -3.5]);
});

test('each side has sixteen slots of its own, clear of the board, the hinge and each other', () => {
  for (const side of [0, 1] as const) {
    const slots = Array.from({length: 16}, (_, i) => slotOf(side, i));
    for (const [i, [x, y, z]] of slots.entries()) {
      assert.ok(side ? x < -4.3 : x > 4.3, `side ${side} slot ${i} at ${x}`);
      assert.ok(y < 0, 'laid in the velvet, below the board'); assert.ok(Math.abs(z) > .36 && Math.abs(z) < 4.2);
      for (const other of slots.slice(0, i)) assert.ok(apart(other, [x, y, z]) > .63, `slots ${i} touch`);
    }
  }
});

test('the whole board fits', () => {
  const corners = [-4, 4].flatMap(x => [-4, 4].map(z => [x, 0, z] as const)), slots = ([0, 1] as const).flatMap(side => Array.from({length: 16}, (_, i) => slotOf(side, i)));
  const poses: Nest[] = [HOME, ...[-2.6, -1.57, .7].flatMap(turn => [.2, .9, 2].map(tilt => clampNest({turn, tilt, zoom: 1})))];
  for (const [width, height] of SCREENS) for (const nest of poses) {
    const camera = cameraAt(nestEye(nest, width / height), width / height);
    for (const point of [...corners, ...slots]) {
      const {x, y, z} = new THREE.Vector3(...point).project(camera);
      assert.ok(Math.abs(x) < 1 && Math.abs(y) < 1 && z < 1, `${point} falls outside ${width}x${height} at ${JSON.stringify(nest)}`);
    }
  }
});

test('the nest can look straight down, never from below, and zooms', () => {
  assert.ok(clampNest({turn: 0, tilt: 9, zoom: 1}).tilt > 1.56);
  assert.ok(clampNest({turn: 0, tilt: -9, zoom: 1}).tilt > .3);
  assert.equal(clampNest({turn: 0, tilt: 1, zoom: .1}).zoom, 1);
  assert.ok(clampNest({turn: 0, tilt: 1, zoom: 99}).zoom < 10);
  assert.ok(Math.abs(clampNest({turn: 2 * Math.PI + .25, tilt: 1, zoom: 1}).turn - .25) < 1e-9);
  assert.deepEqual(clampNest(HOME), HOME);
  const down = nestEye(clampNest({turn: 0, tilt: 9, zoom: 1}), 1.6), camera = cameraAt(down, 1.6);
  const [a, h] = [0, 7].map(at => new THREE.Vector3(...centreOf(at)).project(camera));
  assert.ok(a.x < h.x && Math.abs(a.y - h.y) < .01, 'rank 1 still lies level at the foot of the view');
  assert.ok(nestEye({...HOME, zoom: 2}, 1.6).fov < nestEye(HOME, 1.6).fov);
});

test('a dive looks at its piece', () => {
  for (let at = 0; at < 64; at++) for (const kind of KINDS) for (const look of LOOKS) {
    const eye = diveEye(at, kind, look), camera = cameraAt(eye, 390 / 844), centre = centreOf(at), where = `${at} ${kind} ${JSON.stringify(look)}`;
    const middle = new THREE.Vector3(centre[0], HEIGHTS[kind] * .5, centre[2]).project(camera);
    assert.ok(Math.abs(middle.x) < .05 && Math.abs(middle.y) < .5 && middle.z < 1, `${where} looks away`);
    // Its foot fits across even a narrow phone, so the piece is never cropped at the sides.
    const [left, right] = [-1, 1].map(side => new THREE.Vector3(side, 0, 0).applyQuaternion(camera.quaternion).setLength(FEET[kind]).add(new THREE.Vector3(...centre)).project(camera));
    assert.ok(Math.abs(left.x) < 1 && Math.abs(right.x) < 1, `${where} is cropped`);
    assert.ok(eye.position[1] > .2, `${where} is under the rim`);
    assert.ok(Math.hypot(...eye.position.map((v, i) => v - eye.target[i])) > 1, `${where} is inside the piece`);
  }
});

test('pieces that would fill the lens are listed, and never the one being looked at', () => {
  const board = Board.fromFen(START);
  assert.deepEqual(blocking(nestEye(HOME, 1.6), board), []);
  for (let at = 0; at < 64; at++) {
    const piece = board.at(at); if (!piece) continue;
    for (const look of LOOKS) {
      const eye = diveEye(at, piece.kind, look), hidden = blocking(eye, board);
      assert.ok(!hidden.includes(at)); assert.ok(hidden.every(other => board.at(other)));
      for (let other = 0; other < 64; other++) {
        const near = board.at(other);
        if (near && other !== at && apart(centreOf(other), eye.position) < .6 && eye.position[1] < HEIGHTS[near.kind]) assert.ok(hidden.includes(other), `${other} fills the lens from ${at}`);
      }
    }
  }
  // Something in the way hides, though it is further from the lens than the last rule reaches.
  const pair = Board.fromFen('k7/8/8/8/8/4Q3/8/4K3 w - - 0 1'), e1 = square('e1');
  const across: Eye = {position: [.5, .8, 5.6], target: [.5, .7, 1.5], fov: 42};
  assert.deepEqual(blocking(across, pair), [e1]);
});

test('the way between two views keeps clear of the water and the pieces', () => {
  const nest = nestEye(HOME, 1.6), down = nestEye(clampNest({turn: 1, tilt: 9, zoom: 1}), 1.6);
  const dives = [0, 12, 27, 36, 63].flatMap(at => LOOKS.filter((_, i) => i % 4 === 0).map(look => diveEye(at, QUEEN, look)));
  const tallest = HEIGHTS[KING] + .1;
  for (const [a, b] of dives.flatMap((dive, i) => [[nest, dive], [dive, nest], [down, dive], [dive, dives[(i * 7 + 3) % dives.length]]] as const)) {
    assert.deepEqual(between(a, b, 0), a); assert.deepEqual(between(a, b, 1), b);
    let last = a.position;
    for (let step = 1; step <= 100; step++) {
      const {position, fov} = between(a, b, step / 100);
      assert.ok(position[1] > .2); assert.ok(fov >= Math.min(a.fov, b.fov) - 1e-9 && fov <= Math.max(a.fov, b.fov) + 1e-9);
      // Beside either end the pieces are hidden by `blocking`; everywhere else the eye goes over the tallest.
      if (apart(position, a.position) > .5 && apart(position, b.position) > .5) assert.ok(position[1] > tallest, `at ${step}% the eye is ${position[1]} up`);
      assert.ok(Math.hypot(...position.map((v, i) => v - last[i])) < 1.2, `jumps at ${step}%`);
      last = position;
    }
  }
});
