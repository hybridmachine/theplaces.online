import {after, afterEach, beforeEach, mock, test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {nameOf, square} from '../shared/chess/board.ts';
import {HOME, centreOf} from '../public/space/chess/camera.ts';
import {PLAIN} from '../public/space/chess/finish.ts';
import {ChessHand} from '../public/space/chess/hand.ts';
import type {Placed} from '../public/space/chess/motion.ts';
import {HEIGHTS, createPieces} from '../public/space/chess/pieces.ts';
import {BoardView} from '../public/space/chess/view.ts';
import {pack} from '../shared/chess/record.ts';
import {CHESS_KEY} from '../public/space/chess/memory.ts';
import {browser, kept, table} from './chess-table.ts';

const SIZE = [1280, 800] as const;
const carvings = createPieces(THREE, {textures: PLAIN}); after(() => carvings.dispose());
beforeEach(() => mock.timers.enable({apis: ['setTimeout']})); afterEach(() => mock.timers.reset());
type Spot = readonly [number, number];
/** The board as the page has it, with real presses and keys, and a game that has begun with these moves. */
function board(t: TestContext, {moves = '', minutes = 0, reduced = false, touch = false, replies = '', size = SIZE, warnings = false}: {warnings?: boolean; moves?: string; minutes?: 0 | 10; reduced?: boolean; touch?: boolean; replies?: string; size?: Spot} = {}) {
  const page = new EventTarget(), doc = Object.assign(new EventTarget(), {hidden: false, defaultView: page}), spoken: string[] = []; let escapes = 0;
  const element = Object.assign(new EventTarget(), {ownerDocument: doc, style: {cursor: ''}, setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({left: 0, top: 0}), matches: () => true});
  const it = table({slow: true, replies, storage: browser(kept(moves, {warnings, ...minutes ? {minutes, left: [600_000, 600_000]} : {}})), changed: () => hand.follow()}), {play} = it, view = new BoardView({reduced}); view.resize(...size, 0);
  const hand: ChessHand = new ChessHand(element, {play, view, meets: carvings.meets, now: () => it.time, changed() {}, speak: text => { spoken.push(text); }, escape: () => { if (!hand.back()) escapes++; }}); t.after(() => hand.dispose());
  let pieces: Placed[] = [];
  const send = (type: string, [clientX, clientY]: Spot, pointerId = 1, button = 0) => element.dispatchEvent(Object.defineProperty(Object.assign(new Event(type, {cancelable: true}), {
    pointerId, pointerType: touch ? 'touch' : 'mouse', clientX, clientY, button: type === 'pointermove' ? -1 : button, buttons: type === 'pointerup' ? 0 : 1
  }), 'timeStamp', {value: it.time}));
  const up = (at: Spot, id = 1) => { send('pointerup', at, id); send('lostpointercapture', at, id); };
  /** The middle of a square, or as high as the head of what stands there. */
  const at = (name: string, height = 0): Spot => { const {x, y} = view.pointOf(square(name), it.time), foot = view.pointOf(square(name) - 8, it.time); return [x, y - height * (foot.y - y)]; };
  const head = (name: string) => { const piece = play.board.at(square(name)); return at(name, piece ? HEIGHTS[piece.kind] * .55 : 0); };
  const wait = async (ms: number) => { await it.wait(ms, time => { mock.timers.tick(50); pieces = hand.frame(time); }); };
  const tap = async (where: Spot | string, id = 1) => { const spot = typeof where === 'string' ? head(where) : where; send('pointerdown', spot, id); await wait(50); up(spot, id); };
  return {
    it, play, view, hand, element, size, send, up, at, head, wait, tap, spoken, page, doc, get escapes() { return escapes; }, get pieces() { return pieces; },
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

// Dark's queen has just been moved to where light's next takes it, and light gives up.
const GIVEN_UP = 'e2e4 e7e5 d1h5 g8f6 a2a3 a7a6 h5e5 f8e7 e5e7 d8e7';
test('in a look back the pieces stand where they stood, and a tap or a key moves none of them', async t => {
  const b = board(t, {moves: GIVEN_UP}); await b.start(); b.play.resign(); await b.wait(2000); const end = b.pieces.map(({id, kind, at}) => ({id, kind, at}));
  b.hand.dive(); await b.tap('e7'); await b.wait(2000); assert.equal(b.hand.dived, 'beside'); void b.play.lookBack(); while (b.it.crew.wondering) await b.it.crew.tell(); assert.equal(b.play.review?.points.length, 2); await b.wait(2000); assert.equal(b.hand.dived, 'above', 'whoever was beside a piece would be beside another');
  const {played} = b.play.review?.points[0] ?? {played: null}; assert.equal(played?.from, square('a2')); assert.deepEqual(b.piece('h5')?.at, centreOf(square('h5'))); assert.equal(b.pieces.filter(({id}) => id >= 64).length, 0, 'nothing had been taken');
  await b.tap('d2'); await b.tap(b.at('d4')); b.down(b.head('g1')); b.drag(b.at('f3')); await b.wait(300); b.up(b.at('f3')); for (const key of ['ArrowUp', 'Enter', 'ArrowUp', 'Enter']) b.key(key); await b.wait(1000); assert.equal(b.play.selected, null); assert.equal(b.play.phase, 'review'); assert.equal(b.play.moves.length, 4);
  // They can still be looked at from beside them, but not from one moment to the next.
  b.hand.dive(); await b.tap('e1'); await b.wait(2000); const wasBeside = b.hand.dived; b.play.reviewStep(1); await b.wait(2000); assert.equal(wasBeside, 'beside'); assert.equal(b.hand.dived, 'above');
  b.play.closeReview(); await b.wait(3000); assert.deepEqual(b.pieces.map(({id, kind, at}) => ({id, kind, at})), end);
});

test('a capture waits to see whether the tap is one of two', async t => {
  const b = board(t, {moves: 'e2e4 d7d5'}); await b.start(); await b.tap('e4'); await b.tap('d5'); assert.equal(b.play.moves.length, 2); assert.equal(b.hand.marks().cursor, square('d5'), 'the square answers at once'); await b.wait(300); assert.equal(b.play.moves.length, 2); await b.wait(100); assert.equal(b.it.moves, 'e2e4 d7d5 e4d5');
  const c = board(t, {moves: 'e2e4 d7d5'}); await c.start(); await c.tap('e4'); await c.tap('d5'); await c.wait(100); await c.tap('d5'); await c.wait(3000); assert.equal(c.play.moves.length, 2); assert.ok(c.view.diving); assert.equal(c.play.selected, null);
  // A second press held too long to be a tap was no wish to dive.
  const d = board(t, {moves: 'e2e4 d7d5'}); await d.start(); await d.tap('e4'); await d.tap('d5'); d.down(d.head('d5')); await d.wait(900); assert.equal(d.play.moves.length, 2); d.up(d.head('d5')); assert.equal(d.play.moves.length, 3);
});

test('a capture that waits is not played once the player has turned to something else', async t => {
  for (const turn of ['press', 'focus'] as const) {
    const b = board(t, {moves: 'e2e4 d7d5'}); await b.start(); await b.tap('e4'); await b.tap('d5'); assert.equal(b.hand.marks().cursor, square('d5'));
    if (turn === 'press') b.doc.dispatchEvent(new Event('pointerdown')); else b.element.dispatchEvent(new Event('blur'));
    await b.wait(1000); assert.equal(b.play.moves.length, 2, turn); assert.equal(b.hand.marks().cursor, null); assert.equal(b.play.selected, square('e4'), 'and it is still chosen');
  }
});

test('the other buttons of a mouse mean nothing', async t => {
  const b = board(t, {moves: 'e2e4 d7d5'}); await b.start(); await b.tap('e4'); await b.tap('d5'); b.send('pointerdown', b.at('b5'), 2, 2); await b.wait(500); assert.equal(b.it.moves, 'e2e4 d7d5 e4d5', 'what waits goes on when it is due');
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

/** What is drawn at a point: the square of the first carving there, or null where the board shows. */
function drawn(b: ReturnType<typeof board>) {
  const {size} = b, eye = b.view.eye(b.it.time), camera = new THREE.PerspectiveCamera(eye.fov, size[0] / size[1], .05, 400), ray = new THREE.Raycaster(), shown = createPieces(THREE, {textures: PLAIN});
  camera.position.set(...eye.position); camera.lookAt(...eye.target); camera.updateMatrixWorld();
  // Each stands alone, so that whatever is met says whose it is. A king and his anchor are two carvings.
  const met = b.pieces.filter(({id}) => id < 64).flatMap(piece => { shown.place([piece]); const solids = shown.group.children.filter(child => child.visible && child instanceof THREE.InstancedMesh && child.name !== 'contact' && child.count > 0); assert.equal(solids.length, piece.kind === 6 ? 2 : 1); return solids.flatMap(solid => solid instanceof THREE.InstancedMesh ? [{id: piece.id, solid: new THREE.Mesh(solid.geometry), at: piece.at, lift: piece.lift}] : []); });
  for (const {solid, at: [x, y, z], lift} of met) { solid.position.set(x, y + lift, z); solid.updateMatrixWorld(); }
  return {
    at([x, y]: Spot) { ray.setFromCamera(new THREE.Vector2(x / size[0] * 2 - 1, 1 - y / size[1] * 2), camera); const hits = met.flatMap(({id, solid}) => ray.intersectObject(solid).slice(0, 1).map(({distance}) => ({id, distance}))).sort((p, q) => p.distance - q.distance); return hits[0]?.id ?? null; },
    /** So far from the middle of a square, on the screen. */
    spot(name: string, dx: number, dz: number): Spot { const [x, , z] = centreOf(square(name)), {x: across, y: up} = new THREE.Vector3(x + dx, 0, z + dz).project(camera); return [(across + 1) / 2 * size[0], (1 - up) / 2 * size[1]]; }
  };
}
const DOT = [[0, 0], [.13, 0], [-.13, 0], [0, .13], [0, -.13], [.07, .07], [-.07, .07], [.07, -.07], [-.07, -.07]] as const, RING = Array.from({length: 24}, (_, i) => (i + .5) * Math.PI / 12).map(a => [.445 * Math.cos(a), .445 * Math.sin(a)] as const).filter(([x, z]) => Math.min(Math.abs(x), Math.abs(z)) > .12);
const BISHOP = 'e2e3 e7e5 d2d4 b8c6 d4e5 c6e5 f2f4 f8b4 c2c3 b4c3 b1c3 d7d6 f4e5 d6e5 f1d3 a7a6', KINGS = 'd2d3 a7a6 e1d2 a6a5 d2c3 a5a4 e2e3 h7h6 d1g4 g7g6', ROOK = 'b2b3 e7e5 c1b2 a7a6 a2a4 a6a5 a1a3 h7h6 a3a1 h6h5 a1a3 g7g6 b3b4 a5b4 a3d3 c7c6 d3d4 c6c5 d4e4 b7b6', DARK_QUEEN = 'e2e4 d7d5 e4d5 d8d5 b1c3 d5d4 d1e2 a7a6 e2c4 a6a5';

test('a mark takes a tap where it shows, and a carving wherever it covers one', async t => {
  const count = {shows: 0, roomOnly: 0, ringInRoom: 0, own: 0, taken: 0, partly: 0};
  for (const [moves, from, touch, turn] of [[BISHOP, 'd1', true, 0], [BISHOP, 'c1', false, 0], [KINGS, 'g4', true, 0], [KINGS, 'c3', false, 0], [DARK_QUEEN, 'c4', true, 0], [DARK_QUEEN, 'e1', false, 0], [ROOK, 'b2', true, 0], [BISHOP, 'd1', true, Math.PI], [KINGS, 'g4', false, 2.4]] as const) {
    // Seen from behind they are lower and closer together, so that one carving stands before another.
    const b = board(t, {moves, touch}); b.view.place({...HOME, turn, ...turn && {tilt: .3}}); await b.start(); const chosen = square(from), choose = async () => { b.play.tap(null); b.play.tap(chosen); await b.wait(450); assert.equal(b.play.selected, chosen); };
    await choose(); const seen = drawn(b), {quiet, captures} = b.hand.marks(), before = b.it.moves;
    for (const to of [...quiet, ...captures]) {
      const name = nameOf(to); let open = 0, hidden = 0;
      for (const [dx, dz] of captures.includes(to) ? RING : DOT) {
        const spot = seen.spot(name, dx, dz), over = seen.at(spot), what = `${from}, the mark on ${name} at ${dx.toFixed(2)}, ${dz.toFixed(2)}, under ${over === null ? 'nothing' : nameOf(over)}`;
        await b.tap(spot); await b.wait(450); const moved = b.play.moves.at(-1), did = b.it.moves !== before;
        if (over === null || over === to) { if (over === null) { open++; count.shows++; if (b.view.piecesUnder({x: spot[0], y: spot[1]}, b.play.board, 0).some(at => at !== to)) { count.roomOnly++; if (captures.includes(to)) count.ringInRoom++; } } assert.ok(did, what); assert.deepEqual([moved?.from, moved?.to], [chosen, to], what); }
        else if (captures.includes(over)) { hidden++; count.taken++; assert.deepEqual([did, moved?.to], [true, over], what); }
        else { hidden++; if (b.play.board.at(over)?.side === 0) count.own++; assert.equal(did, false, what); if (over !== chosen && b.play.board.at(over)?.side === 0 && b.play.ways(over).length) assert.equal(b.play.selected, over, what); }
        if (did) { b.play.takeBack(); await b.wait(100); } await choose();
      }
      if (open && hidden) count.partly++;
    }
  }
  // The positions are worth nothing unless each of these happens in them.
  assert.ok(count.shows > 150 && count.roomOnly > 10 && count.ringInRoom > 1 && count.own > 20 && count.taken > 3 && count.partly > 5, JSON.stringify(count)); t.diagnostic(JSON.stringify(count));
});

test('the dot behind the bishop goes to c2, and lifting or diving still mean the bishop', async t => {
  for (const touch of [true, false]) {
    const b = board(t, {moves: BISHOP, touch}); await b.start(); b.play.tap(square('d1')); await b.wait(450); const seen = drawn(b), middle = seen.spot('c2', 0, 0); assert.equal(seen.at(middle), null); assert.equal(b.view.piecesUnder({x: middle[0], y: middle[1]}, b.play.board, b.it.time)[0], square('c1'));
    // One tap too many is no wish to dive.
    await b.tap(middle); await b.wait(50); await b.tap(middle); await b.wait(100); assert.equal(b.it.moves.slice(-4), 'd1c2'); assert.equal(b.view.diving, false); b.play.takeBack(); await b.wait(500); b.play.tap(square('d1')); await b.wait(100);
    // Outside the dot, in the room round him, it is still the bishop.
    const beside = [[0, .22], [.05, .22], [-.05, .22], [0, .3]].map(([dx, dz]) => seen.spot('c2', dx, dz)).filter(([x, y]) => b.view.piecesUnder({x, y}, b.play.board, b.it.time)[0] === square('c1')); assert.ok(beside.length > 1); for (const at of beside) { await b.tap(at); assert.equal(b.play.moves.length, 16); assert.equal(b.play.selected, square('c1')); b.play.tap(null); b.play.tap(square('d1')); await b.wait(450); }
    b.down(middle); b.drag(b.at('b2')); assert.equal(b.play.selected, square('c1')); b.key('Escape'); b.up(b.at('b2')); await b.wait(500);
    // With nothing chosen there is no dot.
    b.play.tap(null); await b.tap(middle); assert.equal(b.play.selected, square('c1')); await b.wait(50); await b.tap(middle); assert.equal(b.view.diving, true);
  }
});

// As small as the board is beside its panel on a phone held upright.
const PHONE = [382, 242] as const;

test('a mark tapped soon after its piece is a move, on the smallest board', async t => {
  const count = {near: 0, moves: 0};
  for (const [moves, touch] of [['', true], ['', false], [BISHOP, true], [DARK_QUEEN, true]] as const) {
    const b = board(t, {moves, touch, size: PHONE}), before = b.it.moves, looks = new Map<string, ReturnType<typeof drawn>>(); await b.start();
    for (let from = 0; from < 64; from++) {
      const ways = b.play.board.at(from)?.side === 0 ? [...new Set(b.play.ways(from).map(({to}) => to))] : [], first = b.head(nameOf(from));
      for (const to of ways) for (const [i, soon] of [100, 150, 300].entries()) {
        const taken = b.play.board.at(to) !== null, what = `${nameOf(from)}${nameOf(to)} after ${soon + 50} ms`; await b.tap(first); if (b.play.selected !== from) { b.play.tap(null); await b.wait(500); continue; }
        // The chosen piece is still on its way up, and hides a little more as it rises.
        await b.wait(soon); const look = `${from} ${soon}`, seen = looks.get(look) ?? drawn(b); looks.set(look, seen); const spot = (taken ? RING : DOT).map(([dx, dz]) => seen.spot(nameOf(to), dx, dz)).filter(at => seen.at(at) === null)[i];
        if (spot) {
          const gap = Math.hypot(spot[0] - first[0], spot[1] - first[1]); if (gap <= 15) count.near++; count.moves++;
          await b.tap(spot); await b.wait(400); assert.equal(b.view.diving, false, what); assert.equal(b.it.moves.slice(before.length).trim(), nameOf(from) + nameOf(to), what); b.play.takeBack();
        }
        b.play.tap(null); await b.wait(500);
      }
    }
  }
  assert.ok(count.near > 20 && count.moves > 150, JSON.stringify(count)); t.diagnostic(JSON.stringify(count));
});

test('two presses on a piece dive and move nothing, wobble or not, on the smallest board', async t => {
  // Its marks show between the two presses, and the second still belongs to the first wherever a mark isn't what was touched.
  let wobbled = 0, onMark = 0;
  for (const [moves, chosen, names] of [['', null, ['e2', 'd2', 'a2', 'b1', 'g1']], [DARK_QUEEN, null, ['c4', 'c3', 'g1']], ['e2e4 d7d5', 'e4', ['d5']], [DARK_QUEEN, 'c4', ['d4', 'f7']]] as const) for (const name of names) for (const [dx, dy] of [[0, 0], [4, 0], [-4, 2], [0, 5], [7, 3], [0, -9], [2, -13]] as const) {
    const b = board(t, {moves, touch: true, size: PHONE}), plies = b.it.moves; await b.start(); if (chosen) { b.play.tap(square(chosen)); await b.wait(500); }
    const first = b.head(name), next: Spot = [first[0] + dx, first[1] + dy]; await b.tap(first); await b.wait(100); const {quiet, captures} = b.hand.marks(), at = b.view.ground({x: next[0], y: next[1]}, b.it.time) ?? [0, 0];
    const own = chosen === null, dot = own && quiet.some(to => { const [x, , z] = centreOf(to); return Math.hypot(at[0] - x, at[1] - z) <= .15; }), ring = own && captures.some(to => { const [x, , z] = centreOf(to); return Math.abs(Math.hypot(at[0] - x, at[1] - z) - .445) <= .06; });
    const marked = (dot || ring) && drawn(b).at(next) === null; await b.tap(next); await b.wait(1000);
    // The one unclear case: a wobble on to a mark, which is what was touched.
    if (marked) { onMark++; assert.equal(b.view.diving, false, `${name}, ${dx}, ${dy}`); assert.notEqual(b.it.moves, plies, `${name}, ${dx}, ${dy}`); continue; }
    if (dx || dy) wobbled++; assert.equal(b.view.diving, true, `${name}, ${dx}, ${dy}`); assert.equal(b.it.moves, plies, `${name}, ${dx}, ${dy}`);
  }
  assert.ok(wobbled > 40 && onMark > 1, `${wobbled}, ${onMark}`);
});

test('three quick taps on a small board move once and never dive', async t => {
  for (const [from, to] of [['e2', 'e3'], ['d2', 'd3'], ['a2', 'a3']] as const) {
    const b = board(t, {touch: true, size: PHONE}); await b.start(); await b.tap(from); await b.wait(100); const spot = b.at(to); await b.tap(spot); await b.wait(100); await b.tap(spot); await b.wait(1000); assert.equal(b.it.moves, from + to); assert.equal(b.view.diving, false, from);
  }
});

test('a king that cannot move gives way on a mark too', async t => {
  // From lower down he stands before both the pawn on e2 and the dot on e3, where the knight may go.
  const b = board(t, {moves: 'b1c3 a7a6 c3d5 a6a5'}); b.view.place({...HOME, tilt: 0}); await b.start(); assert.equal(b.play.ways(square('e1')).length, 0); const choose = async () => { b.play.tap(null); b.play.tap(square('d5')); await b.wait(450); }; await choose(); assert.ok(b.hand.marks().quiet.includes(square('e3')));
  const seen = drawn(b); let gave = 0;
  for (let dz = -.14; dz <= .14; dz += .02) for (let dx = -.14; dx <= .14; dx += .02) {
    const spot = seen.spot('e3', dx, dz), under = b.view.piecesUnder({x: spot[0], y: spot[1]}, b.play.board, b.it.time); if (Math.hypot(dx, dz) > .145 || seen.at(spot) !== square('e1') || under[0] !== square('e1') || under[1] !== square('e2')) continue;
    gave++; await b.tap(spot); await b.wait(450); assert.equal(b.play.moves.length, 4); assert.equal(b.play.selected, square('e2'), `${dx.toFixed(2)}, ${dz.toFixed(2)}`); await choose();
  }
  assert.ok(gave > 5, `${gave}`);
});

test('to touch a crown is to touch who wears it', async t => {
  // The light king on c3 stands before the dot on c4, the queen on d1 before the one on d2, and the dark queen on d4 before the one on d5.
  for (const [moves, from, crowned, dot] of [[KINGS, 'g4', 'c3', 'c4'], [BISHOP, 'd1', 'd1', 'd2'], [DARK_QUEEN, 'c4', 'd4', 'd5']] as const) {
    const b = board(t, {moves}), plies = moves.split(' ').length, own = crowned !== 'd4'; await b.start(); b.play.tap(square(from)); await b.wait(450); assert.ok(b.hand.marks().quiet.includes(square(dot)));
    const seen = drawn(b), [x, y] = b.at(dot); let touched = 0, onDot = 0;
    for (let dy = -48; dy <= 48; dy += 6) for (let dx = -30; dx <= 30; dx += 5) {
      const spot: Spot = [x + dx, y + dy]; if (seen.at(spot) !== square(crowned)) continue; touched++; const [gx = 0, gz = 0] = b.view.ground({x: spot[0], y: spot[1]}, b.it.time) ?? [], [mx, , mz] = centreOf(square(dot)); if (Math.hypot(gx - mx, gz - mz) < .15) onDot++;
      await b.tap(spot); await b.wait(450); if (own) assert.equal(b.play.moves.length, plies, `${dx}, ${dy}`); else assert.equal(b.it.moves.slice(-4), 'c4d4', `${dx}, ${dy}`);
      if (!own) { b.play.takeBack(); await b.wait(100); } b.play.tap(null); b.play.tap(square(from)); await b.wait(450);
    }
    assert.ok(touched > 20 && onDot > 5, `${touched}, ${onDot}`);
  }
  // A pawn whose head is seen behind the queen that is to take it.
  const e = board(t, {moves: 'd2d4 d7d5 d1d3 a7a6 d3f5 a6a5 f5f4 f7f5 g1f3 h7h6 f3g1 h6h5'}); await e.start(); e.play.tap(square('f4')); await e.wait(450); assert.ok(e.hand.marks().captures.includes(square('f5'))); const seen = drawn(e); let heads = 0, wrong = 0;
  for (let dy = -40; dy < 14; dy += 6) for (let dx = -24; dx <= 24; dx += 8) { const [x, y] = e.at('f5'), spot: Spot = [x + dx, y + dy]; if (seen.at(spot) !== square('f5')) continue; heads++; await e.tap(spot); await e.wait(450); if (e.play.moves.length === 12 || e.it.moves.slice(-4) !== 'f4f5') wrong++; if (e.play.moves.length > 12) { e.play.takeBack(); await e.wait(100); } e.play.tap(null); e.play.tap(square('f4')); await e.wait(450); }
  assert.ok(heads > 10 && wrong <= heads * .15, `${wrong} of ${heads}`);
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

test('a drag that isn\'t allowed can be asked about, and one that goes nowhere can\'t', async t => {
  const b = board(t, {moves: 'e2e4 e7e5'}); await b.start(); const carry = async (from: string, to: Spot) => { b.down(b.head(from)); b.drag(to); await b.wait(200); b.up(to); await b.wait(400); };
  await carry('d1', b.at('d5')); assert.equal(b.play.moves.length, 2); assert.deepEqual(b.play.refused, [square('d1'), square('d5')]); assert.equal(b.play.selected, null); assert.equal(b.play.saying, null);
  await carry('a1', b.at('b1')); assert.deepEqual(b.play.refused, [square('a1'), square('b1')], 'or onto one\'s own'); await carry('g1', SEA); assert.equal(b.play.refused, null); await carry('d1', b.at('d1')); assert.equal(b.play.refused, null);
});

test('the piece asked about is the one that was touched, from above or beside another', async t => {
  // Behind the king, which can't move, a tap would otherwise choose the pawn.
  const b = board(t, {moves: 'e2e4 e7e5'}); await b.start(); b.play.point(); await b.tap('e1'); assert.match(b.play.saying?.title ?? '', /king/); assert.equal(b.play.selected, null); b.play.point(); await b.tap('d8'); assert.match(b.play.saying?.title ?? '', /Their queen/);
  b.play.hush(); await b.wait(500); await b.tap('d1'); await b.wait(50); await b.tap('d1'); await b.wait(3000); assert.ok(b.view.diving); b.play.point(); 
  await b.tap([b.size[0] / 2, b.size[1] / 2]); assert.match(b.play.saying?.title ?? '', /Your queen/); assert.ok(b.view.diving);
});

test('a capture that waits is not played after the swallow\'s move', async t => {
  const b = board(t, {moves: 'e2e4 d7d5'}); await b.start(); void b.play.ask('hint'); await b.it.crew.tell(); b.play.nextStep(); b.play.nextStep(); await b.tap('e4'); await b.tap('d5'); b.play.playHint(); const {length} = b.play.moves; assert.equal(length, 3); await b.wait(3000); assert.equal(b.play.moves.length, 3);
});

test('a move that is looked over shows at once, and only then is made or taken back', async t => {
  const b = board(t, {moves: 'e2e4 e7e5', warnings: true}); await b.start(); await b.tap('g1'); await b.tap(b.at('g5')); assert.equal(b.play.selected, null); await b.tap('g1'); await b.tap(b.at('f3')); assert.equal(b.play.phase, 'checking'); assert.equal(b.hand.marks().cursor, square('f3'));
  await b.wait(400); assert.deepEqual(b.piece('g1')?.at, centreOf(square('f3')), 'it waits above the square'); assert.ok((b.piece('g1')?.lift ?? 0) > .2); await b.it.crew.tell(null); await b.wait(100); assert.equal(b.it.moves, 'e2e4 e7e5 g1f3'); await b.wait(1500); assert.deepEqual(b.piece('f3')?.at, centreOf(square('f3'))); assert.equal(b.piece('f3')?.lift, 0);
  // Dragged there, it stays where it was let go. If there is something to say it goes home, and can be moved from there.
  const c = board(t, {moves: 'e2e4 e7e5 g1f3 b8c6', warnings: true}); await c.start(); c.down(c.head('f3')); c.drag(c.at('g5')); await c.wait(300); c.up(c.at('g5')); assert.equal(c.play.phase, 'checking'); await c.wait(100); assert.ok(Math.abs((c.piece('f3')?.at[0] ?? 0) - centreOf(square('g5'))[0]) < .2);
  await c.it.crew.tell(); await c.wait(50); assert.equal(c.play.phase, 'warned'); assert.equal(c.hand.marks().cursor, null); await c.wait(1000); assert.deepEqual(c.piece('f3')?.at, centreOf(square('f3'))); assert.equal(c.piece('f3')?.lift, 0);
  await c.tap('d2'); await c.tap(c.at('d4')); c.key('Enter'); await c.wait(500); assert.equal(c.play.phase, 'warned'); c.down(SEA); c.drag([140, 60]); await c.wait(50); c.up([140, 60]); assert.ok(c.view.changed, 'but the board can be turned');
  c.play.answerWarning('anyway'); await c.wait(100); const [x] = c.piece('g5')?.at ?? [0]; assert.ok(x < centreOf(square('g5'))[0], 'it sets out from its own square'); await c.wait(2000); assert.deepEqual(c.piece('g5')?.at, centreOf(square('g5')));
});

test('a dive that puts a piece back says so', async t => {
  const b = board(t), last = () => b.spoken.at(-1); await b.start(); b.key('Enter'); assert.equal(last(), 'Pawn on e2 picked up. It can go to 2 squares.'); b.key('ArrowLeft'); b.key('d'); assert.equal(b.play.selected, null); assert.equal(last(), 'Pawn on e2 put back.'); assert.equal(b.view.diving, true); b.key('Escape'); await b.wait(1500);
  // So does the button, which asks which piece to dive to. With nothing picked up there is nothing to say.
  b.key('Enter'); b.hand.dive(); assert.equal(last(), 'Pawn on d2 put back.'); const {length} = b.spoken; b.hand.dive(); b.key('d'); assert.equal(b.view.diving, true); assert.equal(b.spoken.length, length);
});
test('picking up and putting back by keyboard is said, with how many squares there are to go to', async t => {
  const b = board(t), last = () => b.spoken.at(-1); await b.start();
  b.key('Enter'); assert.equal(last(), 'Pawn on e2 picked up. It can go to 2 squares.'); b.key('Enter'); assert.equal(last(), 'Pawn on e2 put back.'); b.key(' '); b.key('Escape'); assert.equal(last(), 'Pawn on e2 put back.'); assert.equal(b.escapes, 0);
  b.key('Enter'); b.key('ArrowLeft'); b.key('Enter'); assert.equal(last(), 'Pawn on d2 picked up. It can go to 2 squares.', 'another in its place'); b.key('ArrowDown'); b.key('Enter'); assert.equal(last(), 'Queen on d1 picked up. It has nowhere to go just now.');
  b.key('ArrowUp'); b.key('Enter'); b.key('ArrowUp'); b.key('ArrowUp'); b.key('ArrowUp'); b.key('Enter'); assert.equal(b.play.selected, null); assert.equal(last(), 'Pawn on d2 put back.', 'where it can\'t go');
  // What a pointer does can be seen, and a move is read out by the game.
  const {length} = b.spoken; await b.tap('e2'); await b.wait(600); await b.tap('e2'); await b.wait(600); assert.equal(b.play.selected, null); assert.equal(b.spoken.length, length); b.key('Enter'); b.key('ArrowUp'); b.key('ArrowUp'); const before = b.spoken.length; b.key('Enter'); assert.equal(b.it.moves, 'e2e4'); assert.equal(b.spoken.length, before);
  // A pawn that may become four things goes to one square all the same.
  const c = board(t, {moves: 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6'}); await c.start(); for (const key of [...Array<string>(4).fill('ArrowLeft').slice(1), ...Array<string>(5).fill('ArrowUp')]) c.key(key); c.key('Enter'); assert.equal(c.spoken.at(-1), 'Pawn on b7 picked up. It can go to 1 square.');
});
