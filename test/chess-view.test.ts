import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {Board, START, parseMove, square, type Kind} from '../shared/chess/board.ts';
import {BOX, HOME, centreOf, clampNest, groundAt, moveNest, nestEye, onScreen, slotOf, type Eye, type Nest} from '../public/space/chess/camera.ts';
import {animate, piecesAt, renumbered} from '../public/space/chess/motion.ts';
import {PLAIN} from '../public/space/chess/finish.ts';
import {HEIGHTS, createPieces} from '../public/space/chess/pieces.ts';
import {BoardView} from '../public/space/chess/view.ts';

const SCREENS = [[1280, 800], [390, 844], [844, 390]] as const, PHONE = SCREENS[1];
const poses: Nest[] = [HOME, ...[-2.6, 0, .7].flatMap(turn => [.6, 9].map(tilt => clampNest({turn, tilt, zoom: 1})))];
const apart = (a: readonly number[], b: readonly number[], [w, h]: readonly [number, number]) => Math.hypot((a[0] - b[0]) * w / 2, (a[1] - b[1]) * h / 2);

test('what is on the screen is where three.js would draw it, and can be found again', () => {
  for (const [w, h] of SCREENS) for (const nest of [...poses, clampNest({...HOME, zoom: 3, at: [2, -1]})]) {
    const eye = nestEye(nest, w / h), camera = new THREE.PerspectiveCamera(eye.fov, w / h, .05, 400); camera.position.set(...eye.position); camera.lookAt(...eye.target); camera.updateMatrixWorld();
    for (const at of [0, 7, 27, 63]) {
      const [x, y] = onScreen(eye, w / h, centreOf(at)), drawn = new THREE.Vector3(...centreOf(at)).project(camera); assert.ok(Math.hypot(x - drawn.x, y - drawn.y) < 1e-9);
      const ground = groundAt(eye, w / h, [x, y]); assert.ok(ground && Math.hypot(ground[0] - centreOf(at)[0], ground[1] - centreOf(at)[2]) < 1e-9);
    }
  }
  assert.equal(groundAt({position: [0, 1, 0], target: [0, 1, -5], fov: 60}, 1, [0, .5]), null, 'the sky is over nothing');
});

test('zooming keeps the square under the fingers where it is', () => {
  for (const size of SCREENS) for (const nest of poses) for (let at = 0; at < 64; at++) {
    const aspect = size[0] / size[1], before = onScreen(nestEye(nest, aspect), aspect, centreOf(at));
    let closer = nest; for (let i = 0; i < 12; i++) closer = moveNest(closer, aspect, 1.1, before);
    assert.ok(closer.zoom > 3); const off = apart(before, onScreen(nestEye(closer, aspect), aspect, centreOf(at)), size);
    assert.ok(off < 8, `square ${at} slips ${off.toFixed(1)} px at ${size} ${JSON.stringify(nest)}`);
    let out = closer; for (let i = 0; i < 14; i++) out = moveNest(out, aspect, 1 / 1.1, before); assert.deepEqual(out, nest, 'and all the way out it is centred again');
  }
});

test('two fingers slide the view, which never leaves the board', () => {
  const aspect = PHONE[0] / PHONE[1], close = clampNest({...HOME, zoom: 2.5}), slid = moveNest(close, aspect, 1, [.3, .05], [-.1, -.02]);
  const was = groundAt(nestEye(close, aspect), aspect, [-.1, -.02]), now = groundAt(nestEye(slid, aspect), aspect, [.3, .05]); assert.ok(was && now && Math.hypot(was[0] - now[0], was[1] - now[1]) < 1e-9);
  for (const turn of [0, 1, 3]) for (const zoom of [1.2, 2, 3.5]) for (const way of [[9, 0], [-9, 0], [0, .9], [0, -.9], [5, -.9]] as const) {
    let nest = clampNest({turn, tilt: HOME.tilt, zoom}); for (let i = 0; i < 9; i++) nest = moveNest(nest, aspect, 1, way, [0, 0]);
    const middle = groundAt(nestEye(nest, aspect), aspect, [0, 0]); assert.ok(middle && Math.abs(middle[0]) <= BOX.x && Math.abs(middle[1]) <= BOX.z, `the middle of the screen is over ${middle}`);
  }
  assert.deepEqual(moveNest(HOME, aspect, 1, [.5, .2], [0, 0]), HOME, 'with the whole board in view there is nowhere to go');
});

test('on a phone a corner can be brought close enough for a finger', () => {
  for (const name of ['a1', 'h1', 'a8', 'h8']) {
    const aspect = PHONE[0] / PHONE[1], corner = centreOf(square(name)), nest = moveNest(HOME, aspect, 2.4, onScreen(nestEye(HOME, aspect), aspect, corner)), eye = nestEye(nest, aspect);
    const [x, y] = onScreen(eye, aspect, corner); assert.ok(Math.abs(x) < .9 && Math.abs(y) < .9);
    const across = apart(onScreen(eye, aspect, [corner[0] - .5, 0, corner[2]]), onScreen(eye, aspect, [corner[0] + .5, 0, corner[2]]), PHONE); assert.ok(across > 60, `${name} is ${across} px`);
  }
});

const view = ([w, h]: readonly [number, number] = SCREENS[0], reduced = false) => { const v = new BoardView({reduced}); v.resize(w, h, 0); return v; };
const px = (v: BoardView, [w, h]: readonly [number, number], at: [number, number, number], now = 0) => { const [x, y] = onScreen(v.eye(now), w / h, at); return {x: (x + 1) / 2 * w, y: (1 - y) / 2 * h}; };

test('what you see is what you touch', () => {
  const board = Board.fromFen(START);
  for (const size of [SCREENS[0], PHONE]) {
    const v = view(size);
    for (let at = 0; at < 64; at++) {
      const piece = board.at(at), [x, , z] = centreOf(at);
      assert.equal(v.squareAt(px(v, size, centreOf(at))), at);
      // Lower down, the piece in front may hide it.
      if (piece) for (const up of [.8, .95]) assert.equal(v.pieceAt(px(v, size, [x, HEIGHTS[piece.kind] * up, z]), board), at, `${at} at ${up}`);
    }
    assert.equal(v.pieceAt(px(v, size, centreOf(square('e5'))), board), null); assert.equal(v.squareAt(px(v, size, [4.6, 0, 0])), null, 'the velvet is no square');
  }
});

test('a head that shows behind another piece is not taken for the one in front', () => {
  // The carvings themselves say what shows. Without it, a tap on a pawn behind the queen that was to take it only let go of her.
  const [w, h] = PHONE, v = view(PHONE), eye = v.eye(0), camera = new THREE.PerspectiveCamera(eye.fov, w / h, .05, 400), ray = new THREE.Raycaster(), pieces = createPieces(THREE, {textures: PLAIN});
  camera.position.set(...eye.position); camera.lookAt(...eye.target); camera.updateMatrixWorld();
  const near = square('f5'), far = square('f6'), {x: left, y: top} = v.pointOf(far, 0);
  for (const front of 'NBRQK') for (const back of 'pnbrq') {
    const board = Board.fromFen(front === 'K' ? `7k/8/5${back}2/5K2/8/8/8/8 w - - 0 1` : `7k/8/5${back}2/5${front}2/8/8/8/K7 w - - 0 1`); let shows = 0, wrong = 0;
    pieces.place([near, far].flatMap(at => { const piece = board.at(at); return piece ? [{...piece, at: centreOf(at), lift: 0, opacity: 1}] : []; })); pieces.group.updateMatrixWorld(true);
    for (let y = top - 40; y < top; y += 2) for (let x = left - 14; x <= left + 14; x += 2) {
      ray.setFromCamera(new THREE.Vector2(x / w * 2 - 1, 1 - y / h * 2), camera); const [hit] = ray.intersectObject(pieces.group, true);
      if (!hit || Math.abs(hit.point.z - centreOf(far)[2]) > .5 || hit.point.y < HEIGHTS[board.at(far)?.kind ?? 1] * .6) continue;
      shows++; if (v.pieceAt({x, y}, board) === near) wrong++;
    }
    assert.ok(shows > 5 && wrong <= shows * .15, `${back} behind ${front}: ${wrong} of ${shows} points`);
  }
  pieces.dispose();
});

test('the box keeps clear of what is written above and below it', () => {
  const v = view(PHONE), clear = {top: 90, bottom: 120}; v.resize(PHONE[0], 500, 0, clear); const board = Board.fromFen(START), corner = v.pointOf(0, 0), far = v.pointOf(63, 0);
  assert.ok(corner.y < 380 && far.y > 90); assert.equal(v.squareAt(corner), 0); assert.equal(v.squareAt(far), 63); assert.equal(v.pieceAt({x: corner.x, y: corner.y - 12}, board), 0);
  assert.deepEqual(v.eye(0), nestEye(HOME, 390 / 290));
});

test('the box keeps clear of what is written beside it', () => {
  const v = view(); v.resize(1280, 800, 0, {top: 20, right: 390, bottom: 80}); const corners = ['a1', 'h1', 'a8', 'h8'].map(name => v.pointOf(square(name), 0)); assert.ok(corners.every(({x, y}) => x > 0 && x < 890 && y > 20 && y < 720), JSON.stringify(corners));
  assert.deepEqual(v.eye(0), nestEye(HOME, 890 / 700)); assert.equal(v.squareAt(corners[1]), 7); v.resize(1280, 800, 0, {left: 390}); assert.equal(v.squareAt(v.pointOf(0, 0)), 0); assert.ok(v.pointOf(0, 0).x > 390);
});

test('a piece that takes one hidden from the lens stays in sight', () => {
  // The number of the square it comes to belonged, a moment ago, to a pawn too close to be drawn.
  const before = Board.fromFen('rnbqkbnr/ppp1pppp/8/3p4/4P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 0 1'), move = parseMove('d5e4'), after = before.clone(); after.make(move);
  const v = view(); v.dive(square('e1'), 6, 0); v.turn(400, 0, 3000); let now = 3000; const show = (pieces: ReturnType<typeof piecesAt>) => new Map(v.fade(pieces, now).map(piece => [piece.id, piece.opacity]));
  for (; now < 6000; now += 16) show(piecesAt(before, [[], []], null, now)); const was = show(piecesAt(before, [[], []], null, now)); assert.equal(was.get(square('e4')), 0); assert.equal(was.get(square('d5')), 1);
  v.renumber(renumbered(before, move, 0)); const moving = animate(before, move, now, false); now += 16; const is = show(piecesAt(after, [[1], []], moving, now)); assert.ok((is.get(square('e4')) ?? 0) > .9, 'the one that takes it'); assert.ok((is.get(64) ?? 1) < .2, 'the one that is taken');
  // And one that was hidden itself comes into sight no faster for having moved.
  const other = view(); other.dive(square('e1'), 6, 0); other.turn(400, 0, 3000); for (now = 3000; now < 6000; now += 16) other.fade(piecesAt(before, [[], []], null, now), now);
  other.renumber([[square('e4'), square('e5')]]); const [pawn] = other.fade([{id: square('e5'), side: 0, kind: 1, at: centreOf(square('e8')), lift: 0, opacity: 1}], now); assert.ok(pawn.opacity > 0 && pawn.opacity < .2, `${pawn.opacity}`);
});

// Between one frame and the next, the most the camera turns, in degrees.
const turned = (a: Eye, b: Eye) => { const way = ({position: p, target: t}: Eye) => new THREE.Vector3(t[0] - p[0], t[1] - p[1], t[2] - p[2]); return way(a).angleTo(way(b)) * 180 / Math.PI; };
const moved = (a: Eye, b: Eye) => Math.hypot(...a.position.map((v, i) => v - b.position[i]));

test('looking round on the way up or down never flings the view about', () => {
  // The look that is exactly opposite the nest, and a little to either side of it. A drag on the way carries the goal across.
  for (const off of [-.03, .03]) for (const start of [60, 400, 900]) for (const reach of [4, -4]) for (const rising of [true, false]) {
    const v = view(); v.dive(square('e4'), 6, 0); v.eye(3000); v.turn(-(Math.PI + .85 + off) / .006, 0, 3000);
    let now = 3000, last = v.eye(now), worst = 0, jump = 0;
    if (rising) v.rise(now); else v.dive(square('d5'), 1, now);
    for (let frame = 0; frame < 240; frame++) {
      now += 1000 / 60; if (now - 3000 > start && now - 3000 < start + 700) v.turn(reach, 0, now);
      const eye = v.eye(now); worst = Math.max(worst, turned(last, eye)); jump = Math.max(jump, moved(last, eye)); last = eye;
    }
    assert.ok(worst < 14, `turns ${worst.toFixed(1)} degrees in a frame, ${off} ${start} ${reach}`); assert.ok(jump < 3.2, `jumps ${jump.toFixed(2)}`);
  }
});

test('a drag takes hold soon after it begins, even on the way', () => {
  const v = view(); v.dive(square('e4'), 6, 0); v.eye(200); v.turn(3, 0, 200); assert.ok(v.travelling(400)); assert.ok(!v.travelling(800));
  const before = v.eye(800); v.turn(30, 0, 801); assert.ok(turned(before, v.eye(801)) > 5);
});

test('rising returns to the view that was left, and a turned screen is refitted', () => {
  const v = view(PHONE); v.zoom(2, {x: 100, y: 300}, undefined, 0); v.turn(50, 10, 0); const left = v.eye(0); v.dive(square('e4'), 6, 0); assert.ok(v.diving); v.eye(3000); v.rise(3000); assert.deepEqual(v.eye(6000), left); assert.ok(!v.diving);
  v.whole(6000); assert.deepEqual(v.eye(9000), nestEye(HOME, 390 / 844)); v.resize(844, 390, 9000); assert.deepEqual(v.eye(9000), nestEye(HOME, 844 / 390));
  const calm = view(PHONE, true); calm.dive(square('e4'), 6, 0); const beside = calm.eye(0); assert.deepEqual(calm.eye(9999), beside, 'with reduced motion the view changes at once');
});

test('a phone laid on its side while close to comes no closer', () => {
  const across = (v: BoardView) => v.pointOf(square('e4'), 0).x - v.pointOf(square('d4'), 0).x, v = view(PHONE); v.zoom(2.5, {x: 200, y: 400}, undefined, 0);
  const upright = across(v); v.resize(844, 390, 0); assert.ok(Math.abs(across(v) / upright - 1) < .15, `${upright} px became ${across(v)}`); v.resize(390, 844, 0); assert.ok(Math.abs(across(v) / upright - 1) < .01);
});

test('the marker is kept in sight', () => {
  const v = view(PHONE); v.zoom(3, {x: 20, y: 540}, undefined, 0); v.show(square('h8'), 0); const at = px(v, PHONE, centreOf(63), 5000); assert.ok(at.x > 20 && at.x < 370 && at.y > 60 && at.y < 780, JSON.stringify(at));
  const settled = v.eye(5000); v.show(square('h8'), 5000); assert.deepEqual(v.eye(9000), settled);
});

test('pieces fade out of the lens\'s way and back, and it never passes through one that can be seen', () => {
  const board = Board.fromFen('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1'), gone: [Kind[], Kind[]] = [[1, 3, 4, 5, 2, 1, 1], [1, 2, 3, 4, 5, 1]], pieces = piecesAt(board, gone, null, 0);
  for (const [from, to] of [['a1', 'h8'], ['e4', 'a7'], ['h2', 'c6'], ['f3', 'e5']] as const) for (const yaw of [0, 250, 520]) {
    const v = view(), seen = new Map<number, number>(); let now = 0; const kind = (name: string) => board.at(square(name))?.kind ?? 1;
    v.dive(square(from), kind(from), 0);
    for (let frame = 0; frame < 420; frame++) {
      now += 1000 / 60; if (frame === 110) v.turn(yaw, 0, now); if (frame === 130) v.dive(square(to), kind(to), now); if (frame === 260) v.rise(now);
      const eye = v.eye(now); if (frame === 110) seen.clear();
      for (const p of v.fade(pieces, now)) {
        const was = seen.get(p.id); if (was !== undefined) assert.ok(Math.abs(p.opacity - was) < .14, `${p.id} goes from ${was} to ${p.opacity}`); seen.set(p.id, p.opacity);
        // A turn made in one jump, as here, gives no time to fade.
        if (p.opacity > .1 && (frame < 110 || frame > 124)) assert.ok(Math.hypot(p.at[0] - eye.position[0], p.at[2] - eye.position[2]) > .45 || eye.position[1] > p.at[1] + HEIGHTS[p.kind], `${from} to ${to}, frame ${frame}: the eye is in ${p.id}, ${p.opacity}`);
      }
    }
    assert.ok(v.fade(pieces, now).every(p => p.opacity === 1), 'from the nest all of them show');
  }
  assert.equal(slotOf(0, 0).length, 3);
});
