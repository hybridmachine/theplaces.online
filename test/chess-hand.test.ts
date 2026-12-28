import {afterEach, beforeEach, mock, test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {nameOf, square} from '../shared/chess/board.ts';
import {centreOf} from '../public/space/chess/camera.ts';
import {PLAIN} from '../public/space/chess/finish.ts';
import {ChessHand} from '../public/space/chess/hand.ts';
import type {Placed} from '../public/space/chess/motion.ts';
import {HEIGHTS, createPieces} from '../public/space/chess/pieces.ts';
import {BoardView} from '../public/space/chess/view.ts';
import {pack} from '../shared/chess/record.ts';
import {CHESS_KEY} from '../public/space/chess/memory.ts';
import {browser, kept, table} from './chess-table.ts';

const SIZE = [1280, 800] as const;
beforeEach(() => mock.timers.enable({apis: ['setTimeout']})); afterEach(() => mock.timers.reset());
type Spot = readonly [number, number];
/** The board as the page has it, with real presses and keys, and a game that has begun with these moves. */
function board(t: TestContext, {moves = '', minutes = 0, reduced = false, touch = false, replies = ''}: {moves?: string; minutes?: 0 | 10; reduced?: boolean; touch?: boolean; replies?: string} = {}) {
  const page = new EventTarget(), doc = Object.assign(new EventTarget(), {hidden: false, defaultView: page}), spoken: string[] = []; let escapes = 0;
  const element = Object.assign(new EventTarget(), {ownerDocument: doc, style: {cursor: ''}, setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({left: 0, top: 0}), matches: () => true});
  const it = table({slow: true, replies, storage: browser(kept(moves, minutes ? {minutes, left: [600_000, 600_000]} : {})), changed: () => hand.follow()}), {play} = it, view = new BoardView({reduced}); view.resize(...SIZE, 0);
  const hand: ChessHand = new ChessHand(element, {play, view, now: () => it.time, changed() {}, speak: text => { spoken.push(text); }, escape: () => { if (!hand.back()) escapes++; }}); t.after(() => hand.dispose());
  let pieces: Placed[] = [];
  const send = (type: string, [clientX, clientY]: Spot, pointerId = 1) => element.dispatchEvent(Object.defineProperty(Object.assign(new Event(type, {cancelable: true}), {
    pointerId, pointerType: touch ? 'touch' : 'mouse', clientX, clientY, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1
  }), 'timeStamp', {value: it.time}));
  const up = (at: Spot, id = 1) => { send('pointerup', at, id); send('lostpointercapture', at, id); };
  /** The middle of a square, or as high as the head of what stands there. */
  const at = (name: string, height = 0): Spot => { const {x, y} = view.pointOf(square(name), it.time), foot = view.pointOf(square(name) - 8, it.time); return [x, y - height * (foot.y - y)]; };
  const head = (name: string) => { const piece = play.board.at(square(name)); return at(name, piece ? HEIGHTS[piece.kind] * .55 : 0); };
  const wait = async (ms: number) => { await it.wait(ms, time => { mock.timers.tick(50); pieces = hand.frame(time); }); };
  const tap = async (where: Spot | string, id = 1) => { const spot = typeof where === 'string' ? head(where) : where; send('pointerdown', spot, id); await wait(50); up(spot, id); };
  return {
    it, play, view, hand, send, up, at, head, wait, tap, spoken, page, doc, get escapes() { return escapes; }, get pieces() { return pieces; },
    down: (where: Spot, id?: number) => send('pointerdown', where, id), drag: (where: Spot, id?: number) => send('pointermove', where, id),
    key: (key: string, more: object = {}) => element.dispatchEvent(Object.assign(new Event('keydown', {cancelable: true}), {key, ...more})),
    async start() { play.carryOn(); await wait(50); }, piece: (name: string) => pieces.find(({id}) => id === square(name))
  };
}
const SEA: Spot = [40, 60];

test('a tap, a drag and the keys each move a piece', async t => {
  const b = board(t, {replies: 'e7e5 b8c6 g8f6'}); await b.start();
  await b.tap('e2'); assert.equal(b.play.selected, square('e2')); await b.tap(b.at('e4')); assert.equal(b.it.moves, 'e2e4'); await b.wait(100); const [, high] = b.piece('e4')?.at ?? []; assert.equal(high, 0); assert.notDeepEqual(b.piece('e4')?.at, centreOf(square('e4')), 'on its way');
  b.it.crew.answer(); await b.wait(5000); assert.deepEqual(b.piece('e4')?.at, centreOf(square('e4')));
  b.down(b.head('g1')); b.drag(b.at('f3')); await b.wait(300); assert.ok((b.piece('g1')?.lift ?? 0) > .25); assert.equal(b.hand.marks().cursor, square('f3')); b.up(b.at('f3')); assert.equal(b.it.moves, 'e2e4 e7e5 g1f3');
  b.it.crew.answer(); await b.wait(5000);
  // The marker sets out from the last press, on g1.
  b.key('ArrowUp'); b.key('ArrowRight'); assert.equal(b.spoken.at(-1), 'light pawn, h2'); b.key('Enter'); b.key('Enter', {repeat: true}); const from = b.play.selected; assert.notEqual(from, null); b.key('ArrowUp'); assert.match(b.spoken.at(-1) ?? '', /you can move here/); b.key('Enter'); assert.equal(b.play.moves.length, 5);
});

test('a capture waits to see whether the tap is one of two', async t => {
  const b = board(t, {moves: 'e2e4 d7d5'}); await b.start(); await b.tap('e4'); await b.tap('d5'); assert.equal(b.play.moves.length, 2); assert.equal(b.hand.marks().cursor, square('d5'), 'the square answers at once'); await b.wait(300); assert.equal(b.play.moves.length, 2); await b.wait(100); assert.equal(b.it.moves, 'e2e4 d7d5 e4d5');
  const c = board(t, {moves: 'e2e4 d7d5'}); await c.start(); await c.tap('e4'); await c.tap('d5'); await c.wait(100); await c.tap('d5'); await c.wait(3000); assert.equal(c.play.moves.length, 2); assert.ok(c.view.diving); assert.equal(c.play.selected, null);
  // A second press held too long to be a tap was no wish to dive.
  const d = board(t, {moves: 'e2e4 d7d5'}); await d.start(); await d.tap('e4'); await d.tap('d5'); d.down(d.head('d5')); await d.wait(900); assert.equal(d.play.moves.length, 2); d.up(d.head('d5')); assert.equal(d.play.moves.length, 3);
});

test('a capture that was interrupted is not played later', async t => {
  for (const stop of ['pointercancel', 'lostpointercapture', 'blur', 'hidden']) {
    const b = board(t, {moves: 'e2e4 d7d5', touch: true}); await b.start(); await b.tap('e4'); await b.tap('d5'); await b.wait(50); b.down(b.head('d5'), 2);
    if (stop === 'blur') b.page.dispatchEvent(new Event('blur')); else if (stop === 'hidden') { b.doc.hidden = true; b.doc.dispatchEvent(new Event('visibilitychange')); b.doc.hidden = false; } else b.send(stop, b.head('d5'), 2);
    await b.wait(5000); assert.equal(b.play.moves.length, 2, stop); assert.equal(b.hand.marks().cursor, null);
    b.down(SEA, 3); b.drag([140, 60], 3); await b.wait(100); b.up([140, 60], 3); await b.wait(1000); assert.equal(b.play.moves.length, 2, `${stop}, and then the sea is dragged`);
  }
});

test('a double tap on the square just moved to only moves', async t => {
  for (const reduced of [true, false]) {
    const b = board(t, {reduced}); await b.start(); await b.tap('e2'); await b.wait(500); await b.tap(b.at('e4')); await b.wait(reduced ? 200 : 100); assert.equal(b.it.moves, 'e2e4'); await b.tap(b.at('e4')); await b.wait(50); assert.equal(b.view.diving, false, `reduced ${reduced}`); assert.equal(b.it.moves, 'e2e4');
    await b.wait(1000); await b.tap('e4'); await b.wait(50); await b.tap('e4'); assert.equal(b.view.diving, true, 'later it is a wish like any other');
  }
});

test('while a piece is held nothing else is begun', async t => {
  const b = board(t); await b.start(); b.down(b.head('d2')); b.drag(b.at('d3')); await b.wait(200); b.key('d'); assert.equal(b.view.diving, false); b.key('Enter'); assert.equal(b.play.selected, square('d2')); assert.equal(b.play.moves.length, 0); b.up(b.at('d3')); assert.equal(b.it.moves, 'd2d3');
});

test('a piece let go too late goes home', async t => {
  // The view has left the nest meanwhile.
  const b = board(t); await b.start(); b.down(b.head('d2')); b.drag(b.at('d3')); await b.wait(200); b.view.dive(square('e1'), 6, b.it.time); b.up(b.at('d3')); await b.wait(2000); assert.equal(b.play.moves.length, 0); assert.deepEqual(b.piece('d2')?.at, centreOf(square('d2')));
  // The clock ran out while it was in the hand, and between two frames.
  for (const frames of [true, false]) {
    const c = board(t, {minutes: 10}); await c.start(); await c.wait(100); c.play.hold('page', true); c.it.sleep(100); c.play.hold('page', false); c.down(c.head('d2')); c.drag(c.at('d3'));
    if (frames) await c.wait(600_100); else { await c.wait(599_000); c.it.sleep(1000); }
    c.up(c.at('d3')); assert.equal(c.play.phase, 'over'); assert.equal(c.play.moves.length, 0); await c.wait(1000); assert.deepEqual(c.piece('d2')?.at, centreOf(square('d2')));
  }
});

test('a game put away takes everything in the hand with it', async t => {
  const b = board(t, {moves: 'e2e4 d7d5'}); await b.start(); b.down(b.head('g1')); b.drag(b.at('f3')); await b.wait(100); b.play.begin({opponent: 'boy', minutes: 0, warnings: false}); b.drag(b.at('h3')); b.up(b.at('h3')); await b.wait(1000); assert.equal(b.play.moves.length, 0); assert.equal(b.play.selected, null); assert.deepEqual(b.piece('g1')?.at, centreOf(square('g1')));
  const c = board(t, {moves: 'e2e4 d7d5'}); await c.start(); await c.tap('e4'); await c.tap('d5'); c.play.takeBack(); await c.wait(1000); assert.equal(c.play.moves.length, 0, 'nor does a capture that was waiting go on');
  c.hand.dive(); assert.equal(c.hand.dived, 'choosing'); await c.tap('a7'); assert.equal(c.hand.dived, 'beside'); c.play.begin({opponent: 'boy', minutes: 0, warnings: false}); assert.equal(c.hand.dived, 'above');
});

test('a press that began in one game means nothing in the next', async t => {
  const b = board(t, {moves: 'e2e4 d7d5'}); await b.start(); b.down(b.head('g1')); b.play.begin({opponent: 'boy', minutes: 0, warnings: false}); b.drag(b.at('f3')); b.up(b.at('f3')); assert.equal(b.play.selected, null); assert.equal(b.play.moves.length, 0);
});

test('a piece that takes one hidden from the lens stays in sight', async t => {
  const b = board(t, {moves: 'e2e4 d7d5', replies: 'd5e4'}); await b.start(); b.play.tryMove(square('b1'), square('c3')); await b.wait(800); b.view.dive(square('e1'), 6, b.it.time); await b.wait(3000); b.view.turn(400, 0, b.it.time); await b.wait(500); assert.equal(b.piece('e4')?.opacity, 0);
  b.it.crew.answer(); while (b.play.phase === 'thinking') await b.wait(50); assert.equal(b.piece('e4')?.side, 1); assert.ok((b.piece('e4')?.opacity ?? 0) > .7);
});

test('a tap on a mark goes there, whatever stands before it', async t => {
  // The queen may go to c2, whose dot shows beside the bishop's spyglass.
  const moves = 'e2e3 e7e5 d2d4 b8c6 d4e5 c6e5 f2f4 f8b4 c2c3 b4c3 b1c3 d7d6 f4e5 d6e5 f1d3 a7a6'; for (const touch of [true, false]) {
    const b = board(t, {moves, touch}); await b.start(); b.play.tap(square('d1')); const eye = b.view.eye(b.it.time), camera = new THREE.PerspectiveCamera(eye.fov, SIZE[0] / SIZE[1], .05, 400), ray = new THREE.Raycaster(), carved = createPieces(THREE, {textures: PLAIN});
    camera.position.set(...eye.position); camera.lookAt(...eye.target); camera.updateMatrixWorld(); carved.place(b.pieces); carved.group.updateMatrixWorld(true);
    const [x, , z] = centreOf(square('c2')), spot = (dx: number, dz: number): Spot => { const {x: across, y: up} = new THREE.Vector3(x + dx, 0, z + dz).project(camera); return [(across + 1) / 2 * SIZE[0], (1 - up) / 2 * SIZE[1]]; };
    const shows = ([px, py]: Spot) => { ray.setFromCamera(new THREE.Vector2(px / SIZE[0] * 2 - 1, 1 - py / SIZE[1] * 2), camera); return !ray.intersectObject(carved.group, true).length; }, behind = ([px, py]: Spot) => b.view.piecesUnder({x: px, y: py}, b.play.board, b.it.time)[0] === square('c1');
    const again = async () => { b.play.takeBack(); await b.wait(500); b.play.tap(square('d1')); await b.wait(100); }; let covered = 0;
    for (const [dx, dz] of [[0, 0], [.1, 0], [-.1, 0], [0, .1], [0, -.1], [.07, .07], [-.07, .07]]) { const at = spot(dx, dz); if (shows(at) && behind(at)) covered++; await b.tap(at); assert.equal(b.it.moves.slice(-4), 'd1c2', `${dx}, ${dz}`); await again(); }
    assert.ok(covered >= 2, `${covered} of them show, in the bishop's room`);
    // Outside the dot it is still the bishop.
    const beside = [[0, .22], [.05, .22], [-.05, .22], [0, .3]].map(([dx, dz]) => spot(dx, dz)).filter(behind); assert.ok(beside.length > 1); for (const at of beside) { await b.tap(at); assert.equal(b.play.moves.length, 16); assert.equal(b.play.selected, square('c1')); b.play.tap(null); b.play.tap(square('d1')); await b.wait(400); }
    // A drag from the dot lifts the bishop, and one tap too many is no wish to dive to him.
    const middle = spot(0, 0); assert.ok(behind(middle)); b.down(middle); b.drag(b.at('b2')); assert.equal(b.play.selected, square('c1')); b.key('Escape'); b.up(b.at('b2')); await b.wait(500); b.play.tap(square('d1')); await b.wait(100);
    await b.tap(middle); await b.wait(50); await b.tap(middle); await b.wait(100); assert.equal(b.it.moves.slice(-4), 'd1c2'); assert.equal(b.view.diving, false); await again(); b.play.tap(null); await b.wait(400);
    // With nothing chosen there is no dot, and it is the bishop as ever.
    await b.tap(middle); assert.equal(b.play.selected, square('c1')); await b.wait(50); await b.tap(middle); assert.equal(b.view.diving, true); carved.dispose();
  }
});

test('a broken ring takes a tap too, and what can be taken is taken', async t => {
  // The rook on e4 stands before the pawn on e5, which the bishop on b2 may take.
  const b = board(t, {moves: 'b2b3 e7e5 c1b2 a7a6 a2a4 a6a5 a1a3 h7h6 a3a1 h6h5 a1a3 g7g6 b3b4 a5b4 a3d3 c7c6 d3d4 c6c5 d4e4 b7b6'}); await b.start(); assert.equal(b.play.phase, 'yours'); b.play.tap(square('b2')); assert.ok(b.hand.marks().captures.includes(square('e5')));
  const ring: Spot[] = []; for (let turn = 0; turn < 60; turn++) { const a = turn * Math.PI / 30, dx = .445 * Math.cos(a), dz = .445 * Math.sin(a), {x, y} = b.view.pointOf(square('e5'), b.it.time), right = b.view.pointOf(square('f5'), b.it.time), foot = b.view.pointOf(square('e4'), b.it.time), at: Spot = [x + dx * (right.x - x), y + dz * (foot.y - y)]; if (Math.min(Math.abs(dx), Math.abs(dz)) > .13 && b.view.squareAt({x: at[0], y: at[1]}, b.it.time) === square('e5') && b.view.piecesUnder({x: at[0], y: at[1]}, b.play.board, b.it.time)[0] === square('e4')) ring.push(at); }
  assert.ok(ring.length > 0); for (const at of ring) { await b.tap(at); assert.equal(b.play.selected, square('b2')); await b.wait(500); assert.equal(b.it.moves.slice(-4), 'b2e5'); b.play.takeBack(); await b.wait(500); b.play.tap(square('b2')); await b.wait(100); }
  // A dark queen's crown hides the dot behind her. To touch the crown is to take her.
  const c = board(t, {moves: 'e2e4 d7d5 e4d5 d8d5 b1c3 d5d4 d1e2 a7a6 e2c4 a6a5'}); await c.start(); c.play.tap(square('c4')); const {quiet, captures} = c.hand.marks(); assert.ok(quiet.includes(square('d5')) && captures.includes(square('d4')));
  await c.tap(c.at('d5')); await c.wait(500); assert.equal(c.it.moves.slice(-4), 'c4d4');
});

test('a move from another tab does not set out from this hand', async t => {
  const shared = (moves: string) => { const b = board(t, {moves}); return {b, further: () => b.it.storage?.setItem(CHESS_KEY, JSON.stringify(pack(kept(`${moves} g1f3`), 9)))}; };
  const {b, further} = shared('e2e4 e7e5'); await b.start(); b.down(b.head('d2')); b.drag(b.at('d4')); await b.wait(300); further(); b.up(b.at('d4')); assert.equal(b.it.moves, 'e2e4 e7e5 g1f3'); await b.wait(50);
  const knight = b.piece('f3'), [x = 0, , z = 0] = knight?.at ?? [], from = centreOf(square('g1')); assert.ok(Math.hypot(x - from[0], z - from[2]) < .6, `it sets out from g1, not from ${x}, ${z}`); await b.wait(2000); assert.deepEqual(b.piece('f3')?.at, centreOf(square('f3'))); assert.deepEqual(b.piece('d2')?.at, centreOf(square('d2')));
  // Nor from where a pawn waited to be something else.
  const line = 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6', p = shared(line); await p.b.start(); await p.b.tap('b7'); await p.b.tap('a8'); await p.b.wait(500); assert.equal(p.b.play.phase, 'promoting'); p.further(); p.b.play.lookAgain(); assert.equal(p.b.play.moves.length, 9); await p.b.wait(50);
  const other = p.b.piece('f3')?.at ?? [0, 0, 0]; assert.ok(Math.hypot(other[0] - from[0], other[2] - from[2]) < .6, `${other}`); await p.b.wait(2000); assert.deepEqual(p.b.piece('b7')?.at, centreOf(square('b7')));
});

test('a glide holds back a move but not a choice', async t => {
  const b = board(t, {replies: 'e7e5'}); await b.start(); await b.tap('e2'); await b.tap(b.at('e4')); await b.wait(700); await b.tap('d1'); assert.equal(b.play.selected, null); b.it.crew.answer(); while (b.play.phase === 'thinking') await b.wait(50);
  assert.equal(b.play.selected, square('d1'), 'tapped while the computer thought'); await b.tap(b.at('h5')); assert.equal(b.play.moves.length, 2); await b.tap('g1'); assert.equal(b.play.selected, square('g1'));
  const {turned} = b.view; b.down(b.head('d1')); b.drag(b.at('h3')); b.up(b.at('h3')); assert.equal(b.view.turned, turned, 'nor does reaching too early swing the board'); await b.wait(1000); await b.tap(b.at('f3')); assert.equal(b.play.moves.length, 3);
});

test('a pawn waits above its last square', async t => {
  const line = 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6', b = board(t, {moves: line}); await b.start(); b.down(b.head('b7')); b.drag(b.head('a8')); await b.wait(200); b.up(b.head('a8')); assert.equal(b.play.phase, 'promoting'); await b.wait(500);
  assert.deepEqual(b.piece('b7')?.at, centreOf(square('a8'))); assert.ok((b.piece('b7')?.lift ?? 0) > 1); assert.equal(b.hand.marks().cursor, square('a8')); b.hand.dive(); assert.equal(b.hand.dived, 'above');
  await b.tap(b.at('d4')); assert.equal(b.play.phase, 'yours'); await b.wait(1000); assert.deepEqual(b.piece('b7')?.at, centreOf(square('b7')));
  await b.tap('b7'); await b.tap('a8'); await b.wait(500); assert.equal(b.play.phase, 'promoting'); b.play.promote(5); await b.wait(1500); assert.equal(b.piece('a8')?.kind, 5); assert.deepEqual(b.piece('a8')?.at, centreOf(square('a8')));
});

test('Dive, and then a piece', async t => {
  const b = board(t); await b.start(); await b.tap('e2'); b.hand.dive(); assert.equal(b.hand.dived, 'choosing'); assert.equal(b.play.selected, null); b.hand.dive(); assert.equal(b.hand.dived, 'above'); b.hand.dive(); await b.tap(b.at('e5')); assert.equal(b.hand.dived, 'above', 'open water is no piece');
  b.hand.dive(); await b.tap('b8'); assert.equal(b.hand.dived, 'beside'); await b.wait(2000); await b.tap(SEA); assert.equal(b.play.selected, null); b.hand.rise(); await b.wait(2000); assert.equal(b.hand.dived, 'above'); assert.equal(b.play.moves.length, 0);
});

test('Escape goes back a step at a time, and then belongs to the page', async t => {
  const b = board(t); await b.start(); b.hand.dive(); await b.tap('b1'); await b.wait(2000); b.key('Escape'); assert.equal(b.view.diving, false); await b.wait(2000); b.hand.dive(); b.key('Escape'); assert.equal(b.hand.dived, 'above'); await b.tap('b1'); assert.equal(b.escapes, 0); b.key('Escape'); assert.equal(b.play.selected, null); b.key('Escape'); assert.equal(b.escapes, 1);
  b.down(b.head('b1')); b.drag(b.at('c3')); b.key('Escape'); b.up(b.at('c3')); assert.equal(b.play.moves.length, 0); assert.equal(b.play.selected, null); assert.equal(b.escapes, 1);
});

test('nothing is heard once it has been put away', async t => {
  const b = board(t); await b.start(); b.hand.dispose(); await b.tap('e2'); b.key('Enter'); b.page.dispatchEvent(new Event('blur')); assert.equal(b.play.selected, null);
});

test('a king in the way gives way to the pawn behind it', async t => {
  // Against the carvings themselves: wherever the king is what shows, and the pawn is behind it.
  const b = board(t, {touch: true}); await b.start(); const eye = b.view.eye(b.it.time), camera = new THREE.PerspectiveCamera(eye.fov, SIZE[0] / SIZE[1], .05, 400), ray = new THREE.Raycaster(), carved = createPieces(THREE, {textures: PLAIN});
  camera.position.set(...eye.position); camera.lookAt(...eye.target); camera.updateMatrixWorld(); carved.place(b.pieces); carved.group.updateMatrixWorld(true);
  const [middle, low] = b.at('e2'), count = {pawn: 0, king: 0, wrong: 0}, seen: Spot[] = [];
  for (let y = low - 60; y < low + 110; y += 6) for (let x = middle - 40; x <= middle + 40; x += 6) {
    ray.setFromCamera(new THREE.Vector2(x / SIZE[0] * 2 - 1, 1 - y / SIZE[1] * 2), camera); const ranks = [...new Set(ray.intersectObject(carved.group, true).map(({point}) => Math.floor(4 - point.z)))]; if (ranks[0] !== 0) continue;
    const behind = ranks[1] === 1; if (behind) seen.push([x, y]); await b.tap([x, y]); const chosen = b.play.selected; b.play.tap(null); await b.wait(400);
    if (behind) { count.pawn++; if (chosen !== square('e2')) count.wrong++; } else if (chosen === square('e1')) count.king++;
  }
  assert.ok(count.pawn > 15 && count.wrong <= count.pawn * .15, JSON.stringify(count)); assert.ok(count.king > 20, 'lower down it is still the king');
  // A dive goes to what is in front.
  const spot = seen.find(([x, y]) => { const [front, behind] = b.view.piecesUnder({x, y}, b.play.board, b.it.time); return front === square('e1') && behind === square('e2'); }) ?? SEA;
  await b.tap(spot); await b.wait(50); assert.equal(b.play.selected, square('e2')); const dived = mock.method(b.view, 'dive'); await b.tap(spot); assert.equal(dived.mock.calls.length, 1); assert.equal(nameOf(dived.mock.calls[0].arguments[0]), 'e1'); carved.dispose();
  // Once the king can move, it is the king that is meant. And what can be taken is taken, whatever stands behind it.
  const c = board(t, {moves: 'd2d4 d7d5'}); await c.start(); const {x, y} = {x: spot[0], y: spot[1]}; assert.equal(c.view.piecesUnder({x, y}, c.play.board, c.it.time)[0], square('e1')); await c.tap(spot); assert.equal(c.play.selected, square('e1'));
});
