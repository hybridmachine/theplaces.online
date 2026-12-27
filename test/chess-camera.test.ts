import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {Board, KING, QUEEN, START, square, type Kind} from '../shared/chess/board.ts';
import {BOX, HOME, between, blocking, centreOf, clampNest, diveEye, fillsLens, nestEye, slotOf, type Eye, type Nest} from '../public/space/chess/camera.ts';
import {PLAIN} from '../public/space/chess/finish.ts';
import {HEIGHTS, createPieces} from '../public/space/chess/pieces.ts';

const SCREENS = [[1280, 800], [390, 844], [844, 390]] as const, KINDS: Kind[] = [1, 2, 3, 4, 5, 6], LOSABLE: Kind[] = [1, 2, 3, 4, 5];
const cameraAt = ({position, target, fov}: Eye, aspect: number) => {
  const camera = new THREE.PerspectiveCamera(fov, aspect, .05, 400);
  camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld();
  return camera;
};
// How far each kind's foot reaches from the middle, on whichever side it is wider, measured from the carvings.
const FEET = (() => {
  const {group, dispose} = createPieces(THREE, {textures: PLAIN}), feet: Record<Kind, number> = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0};
  for (const side of ['light', 'dark']) for (const kind of KINDS) {
    const mesh = group.getObjectByName(`${side}-${kind}`); assert.ok(mesh instanceof THREE.InstancedMesh);
    const at = mesh.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) if (at.getY(i) < .13) feet[kind] = Math.max(feet[kind], Math.hypot(at.getX(i), at.getZ(i)));
  }
  dispose(); return feet;
})();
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
      // Whatever is lost, a queen beside a queen included, no foot stands on another or in the wood round the velvet.
      for (const kind of LOSABLE) {
        const foot = FEET[kind];
        assert.ok(Math.abs(x) - foot > BOX.edge - 1e-6 && Math.abs(x) + foot < BOX.wall + 1e-6, `a ${kind} in slot ${i} is in the wall`);
        assert.ok(Math.abs(z) - foot > BOX.hinge - 1e-6 && Math.abs(z) + foot < BOX.pillow + 1e-6, `a ${kind} in slot ${i} is over the end`);
        for (const [j, other] of slots.slice(0, i).entries()) for (const near of LOSABLE) assert.ok(apart(other, [x, y, z]) >= foot + FEET[near], `a ${kind} in slot ${i} touches a ${near} in slot ${j}`);
      }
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

test('lost pieces hide as those on the board do', () => {
  const slots = ([0, 1] as const).flatMap(side => Array.from({length: 16}, (_, i) => slotOf(side, i)));
  // A pawn on a3 is looked at from over the third of dark's slots.
  assert.ok(fillsLens(diveEye(square('a3'), 1, {yaw: 0, pitch: 0}), slotOf(1, 2), 3));
  let close = 0;
  for (let at = 0; at < 64; at++) for (const kind of (at & 7) % 7 ? [] : KINDS) for (const look of [{yaw: 0, pitch: 0}, ...LOOKS]) {
    const eye = diveEye(at, kind, look);
    for (const slot of slots) for (const lost of KINDS) {
      const away = apart(slot, eye.position), hidden = fillsLens(eye, slot, lost);
      if (away < .7 && eye.position[1] < slot[1] + HEIGHTS[lost] + .15) { close++; assert.ok(hidden, `a lost ${lost} at ${slot} fills the lens beside ${at}, ${JSON.stringify(look)}`); }
      // No more is hidden than need be: nothing well off to the side, behind, or beyond the piece looked at.
      if (away > 1.2 && apart(slot, centreOf(at)) > apart(eye.position, centreOf(at))) assert.ok(!hidden, `a lost ${lost} at ${slot} is out of the way of ${at}`);
    }
  }
  assert.ok(close > 100, `only ${close} were close`);
  assert.ok(slots.every(slot => KINDS.every(kind => !fillsLens(nestEye(HOME, 1.6), slot, kind))));
  // Slots lie lower than the board, so an eye that a pawn on a square would crowd can look over a lost one.
  const over: Eye = {position: [0, 1, 0], target: [0, .5, -3], fov: 42};
  assert.ok(fillsLens(over, [.6, 0, .6], 1)); assert.ok(!fillsLens(over, [.6, -.2, .6], 1));
});

test('the way between two views keeps clear of the water and the pieces', () => {
  const nest = nestEye(HOME, 1.6), down = nestEye(clampNest({turn: 1, tilt: 9, zoom: 1}), 1.6);
  const dives = [0, 12, 27, 36, 63].flatMap(at => LOOKS.filter((_, i) => i % 4 === 0).map(look => diveEye(at, QUEEN, look)));
  const tallest = HEIGHTS[KING] + .1, places = [...Array.from({length: 64}, (_, at) => centreOf(at)), ...([0, 1] as const).flatMap(side => Array.from({length: 16}, (_, i) => slotOf(side, i)))];
  for (const [a, b] of dives.flatMap((dive, i) => [[nest, dive], [dive, nest], [down, dive], [dive, dives[(i * 7 + 3) % dives.length]]] as const)) {
    assert.deepEqual(between(a, b, 0), a); assert.deepEqual(between(a, b, 1), b);
    let last = a.position;
    for (let step = 1; step <= 100; step++) {
      const eye = between(a, b, step / 100), {position, target, fov} = eye;
      // It never passes through a piece that is still drawn, whatever stands on the squares and lies in the slots, nor the one looked at.
      for (const at of places) for (const kind of KINDS) {
        if (apart(position, at) < .7 && position[1] < at[1] + HEIGHTS[kind] + .15) assert.ok(fillsLens(eye, at, kind), `at ${step}% the eye is in a ${kind} at ${at}`);
      }
      assert.ok(Math.hypot(...position.map((v, i) => v - target[i])) > 1.5, `at ${step}% the eye is too near what it looks at`);
      assert.ok(position[1] > .2); assert.ok(fov >= Math.min(a.fov, b.fov) - 1e-9 && fov <= Math.max(a.fov, b.fov) + 1e-9);
      // More than a square and a quarter from both ends the eye is over the tallest piece. Nearer than that it climbs past pieces, and those are hidden.
      if (apart(position, a.position) > 1.25 && apart(position, b.position) > 1.25) assert.ok(position[1] > tallest, `at ${step}% the eye is ${position[1]} up`);
      assert.ok(Math.hypot(...position.map((v, i) => v - last[i])) < 1.2, `jumps at ${step}%`);
      last = position;
    }
  }
});

// The page takes 1.4 seconds over a journey. Between one frame and the next, the most the whole camera turns, in degrees: it counts a view
// that swings round on the spot as well as one that points somewhere new.
const FRAMES = 84;
const largestTurn = (a: Eye, b: Eye) => {
  const cameras = Array.from({length: FRAMES + 1}, (_, i) => cameraAt(between(a, b, i / FRAMES), 1.6));
  return Math.max(...cameras.slice(1).map((camera, i) => camera.quaternion.angleTo(cameras[i].quaternion))) * 180 / Math.PI;
};
// The turn of `look` that puts the eye exactly across the piece from the nest.
const OPPOSITE = Math.PI + .85;

test('the view turns steadily on the way, even from the far side of a piece', () => {
  const nest = nestEye(HOME, 1.6), down = nestEye(clampNest({turn: 0, tilt: 9, zoom: 1}), 1.6), beside = (name: string, kind: Kind, yaw: number) => diveEye(square(name), kind, {yaw, pitch: 0});
  const journeys: [string, Eye, Eye][] = [
    ...[3.8, 3.99, OPPOSITE, 4.2, 0].map((yaw): [string, Eye, Eye] => [`rising from ${yaw.toFixed(2)}`, beside('e4', KING, yaw), nest]),
    ...[0, OPPOSITE].map((yaw): [string, Eye, Eye] => [`diving to ${yaw.toFixed(2)}`, nest, beside('c6', 2, yaw)]),
    ['rising to look straight down', beside('e4', QUEEN, OPPOSITE), down],
    ['round one piece', beside('e4', KING, 0), beside('e4', KING, Math.PI)],
    ['from one piece to the next', beside('e4', KING, 0), beside('d4', 1, Math.PI)],
    ['across the board', beside('a1', 4, 0), beside('h8', 4, Math.PI)]
  ];
  const turns = journeys.map(([name, a, b]) => [name, largestTurn(a, b)] as const);
  assert.deepEqual(turns.filter(([, turn]) => turn > 4), []);
  // The same for every square, kind and look, a little less strictly, since some also swing from almost overhead to level.
  for (let at = 0; at < 64; at += 3) for (const [i, look] of LOOKS.entries()) {
    const dive = diveEye(at, KINDS[(at + i) % 6], look), other = diveEye((at * 5 + i * 7) % 64, KINDS[i % 6], LOOKS[(i * 11 + 4) % LOOKS.length]);
    for (const [a, b] of [[dive, nest], [nest, dive], [dive, other]] as const) assert.ok(largestTurn(a, b) < 5, `${at} ${JSON.stringify(look)}: ${largestTurn(a, b)}`);
  }
});
