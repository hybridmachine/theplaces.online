import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {SceneDescriber, sceneText} from '../public/scene-description.ts';
import {ChessPage} from '../public/chess-page.ts';
import {PLAIN, paintTextures, type ChessTextures} from '../public/space/chess/finish.ts';
import {createPieces} from '../public/space/chess/pieces.ts';
import {createSandglasses} from '../public/space/chess/sandglasses.ts';
import {createIsland} from '../public/space/chess/scene.ts';
import {createSwallow} from '../public/space/chess/swallow.ts';
import {chessTable} from '../public/space/chess/table.ts';
import {BoardView} from '../public/space/chess/view.ts';
import {createShine, fairLight} from '../public/space/chess/weather.ts';
import {chessWords, type Seen} from '../public/space/chess/words.ts';
import {cloudsOver, type ChessLight} from '../shared/chess-light.ts';
import {boardOf} from '../shared/chess/game.ts';
import {moveText} from '../shared/chess/board.ts';
import {open} from './chess-page.ts';
import {browser, kept, played, table} from './chess-table.ts';

const SNAPSHOT = {world: {epoch: 0}}, SHIP = 'The great cabin';
const NOTHING: Seen = {glasses: false, anchors: false, swallow: false, lanterns: false, rain: false, stars: false, moon: false}, ALL: Seen = {glasses: true, anchors: true, swallow: true, lanterns: true, rain: true, stars: true, moon: true};
const TEN = {minutes: 10, left: [600_000, 600_000]} as const, TIME = /clock|\btime\b|minute|sand|hour/i;
const begun = (moves: string, over: Parameters<typeof kept>[1] = {}, options: object = {}) => { const it = table({storage: browser(kept(moves, over)), slow: true, ...options}); it.play.carryOn(); return it; };
const words = (it: ReturnType<typeof table>, seen: Partial<Seen> = {}) => chessWords(it.play, {...NOTHING, ...seen});

test('it tells whose turn it is, the last move and check', () => {
  const first = begun(''); first.play.begin({opponent: 'cook', minutes: 0, warnings: false}); assert.match(words(first), /against the cook/); assert.match(words(first), /It is your move\./); assert.doesNotMatch(words(first), /last move/i);
  assert.match(words(begun('e2e4')), /The cook is to move\. The last move was yours: Pawn to e4\./); assert.match(words(begun('e2e4 e7e5')), /It is your move\. The last move was the cook's: Pawn to e5\./);
  assert.match(words(begun('f2f3 e7e5 b1c3 d8h4')), /It is your move, and your king is in check\. The last move was the cook's: Queen to h4, check\./);
  assert.match(words(begun('e2e4 f7f6 d1h5')), /The cook is to move, and the dark king is in check\./);
  for (const moves of ['', 'e2e4', 'e2e4 e7e5']) assert.doesNotMatch(words(begun(moves), ALL), /black|white|\bwell\b|good|bad|score|\bcount/i);
});

test('and what the game waits for, whatever it is', async () => {
  const none = table({slow: true}); assert.match(words(none), /No game has begun\./); assert.match(words(table({storage: browser(kept('e2e4 e7e5')), slow: true})), /A game against the cook waits to be carried on\. The last move was the cook's/);
  const pawn = begun('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6'); pawn.tap('b7', 'a8'); assert.match(words(pawn), /Your pawn has reached the far side, and you are to say what it becomes\./);
  const careful = begun('e2e4 e7e5 d1h5 b8c6', {warnings: true}); careful.move('h5e5'); assert.match(words(careful), /looking over your move, queen from h5 to e5/); await careful.crew.tell(); await careful.wait(50); if (careful.play.phase === 'warned') assert.match(words(careful), /Your move, queen from h5 to e5, waits while the swallow has a word to say about it\./); else assert.fail(careful.play.phase);
});

test('how it ended, and in a look back which moment is shown', async () => {
  const mate = table({storage: browser(kept('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7')), slow: true}); assert.match(words(mate, {anchors: true}), /The game against the cook is over\. Checkmate: light wins\. .*The dark king has lowered his anchor\./); assert.doesNotMatch(words(mate), /anchor/, 'only while it is to be seen');
  const lost = table({storage: browser(kept('e2e4 e7e5 d1h5 g8f6 a2a3 a7a6 h5e5 f8e7 e5e7 d8e7')), slow: true}); lost.play.carryOn(); lost.play.resign(); assert.match(words(lost, {anchors: true}), /Light resigned, so dark wins\. The light king has lowered his anchor\./);
  void lost.play.lookBack(); assert.match(words(lost), /The swallow is looking the game over\./); while (lost.crew.wondering) await lost.crew.tell();
  assert.match(words(lost, {anchors: true}), /Looking back at a game against the cook that has ended: One of two, at move 3\. The board shows how it stood before that move was made.*The move before it was the cook's: Knight to f6\./); assert.doesNotMatch(words(lost, {anchors: true}), /lowered/); lost.play.reviewStep(1); assert.match(words(lost), /Two of two, at move 5/); lost.play.closeReview(); assert.match(words(lost), /is over\. Light resigned/);
  const even = 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6'; assert.match(words(table({storage: browser(kept(even)), slow: true}), {anchors: true}), /Stalemate.*Both kings have lowered their anchors\./);
});

test('a timed game tells whose clock runs, but no figures, which would never be still, and an untimed one never speaks of time', () => {
  const it = begun('e2e4 e7e5', {minutes: 10, left: [600_000, 600_000]}); assert.match(words(it, {glasses: true}), /A sandglass stands beyond the box for each side, and the sand is falling in yours\./); assert.match(words(it), /The game is timed, and your clock is running\./); assert.doesNotMatch(words(it), /sandglass/); assert.doesNotMatch(words(it, ALL), /\d:\d\d/);
  it.move('g1f3'); assert.match(words(it, {glasses: true}), /falling in dark's\./); it.play.hold('hidden', true); assert.match(words(it, {glasses: true}), /for each side, and the sand is still\./); assert.match(words(it), /The game is timed, and neither clock is running\./);
  const last = begun('e2e4 e7e5', {minutes: 10, left: [40_000, 600_000]}); assert.match(words(last), /You have less than a minute left\./); assert.doesNotMatch(words(it), /less than a minute/);
  for (const moves of ['', 'e2e4', 'e2e4 e7e5', 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7']) for (const one of [begun(moves), table({storage: browser(kept(moves)), slow: true})]) assert.doesNotMatch(words(one, {...ALL, glasses: false}), TIME);
  assert.equal(TEN.minutes, 10);
});

test('lanterns, rain, the swallow, the stars and the moon are claimed only when they are there', () => {
  const it = begun('e2e4 e7e5'), SAID: Partial<Record<keyof Seen, RegExp>> = {lanterns: /lantern/i, rain: /rain/i, swallow: /swallow/i, stars: /star/i, moon: /moon/i};
  for (const [name, said] of Object.entries(SAID)) { assert.doesNotMatch(words(it), said); assert.match(words(it, {[name]: true}), said, name); for (const [other, never] of Object.entries(SAID)) if (other !== name) assert.doesNotMatch(words(it, {[name]: true}), never, `${other} for ${name}`); }
  assert.doesNotMatch(words(it, ALL), /shadow/i);
});

/** The world as it is put together, with nothing really drawn. */
function picture(t: TestContext, {minutes = 0, moves = 'e2e4 e7e5', textures = PLAIN}: {minutes?: 0 | 10; moves?: string; textures?: ChessTextures} = {}) {
  const {page} = open(), it = begun(moves, minutes ? {minutes, left: [600_000, 600_000]} : {}), worn = {textures, shine: createShine(THREE)}, island = createIsland(THREE, {tier: 'plain', ...worn}), pieces = createPieces(THREE, worn), swallow = createSwallow(THREE, worn), glasses = createSandglasses(THREE, island), view = new BoardView({reduced: true});
  island.scene.add(swallow.group, glasses.group); const surface = Object.assign(new EventTarget(), {ownerDocument: page, style: {cursor: ''}, setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({left: 0, top: 0}), matches: () => false, focus() {}});
  const root = Object.assign(page.createElement('section'), {id: 'chess-panel'}), board = chessTable(THREE, {play: it.play, view, surface, panel: root, island, pieces, swallow, glasses, now: () => it.time, say() {}, leave() {}, room: () => ({left: 0, top: 0, right: 800, bottom: 600})}); board.fit(800, 600);
  t.after(() => { board.dispose(); glasses.dispose(); swallow.dispose(); pieces.dispose(); island.dispose(); });
  const materialOf = (name: string) => { const part = island.scene.getObjectByName(name); assert.ok(part instanceof THREE.Mesh || part instanceof THREE.Points, name); return part.material; };
  /** Lays what is written over this much of the picture. */
  const cover = (left: number, top: number, width: number, height: number) => { const card = root.children.find(({className}) => /chess-card/.test(className ?? '')); assert.ok(card); card.getBoundingClientRect = () => ({left, top, width, height}); };
  return {it, island, view, swallow, glasses, cover, seen(over: Partial<ChessLight> = {}) { island.light({...fairLight(), clouds: [.6, .1, 0, 0], ...over}); board.draw({render: (_scene, camera) => { camera.updateMatrixWorld(); }}, 40); return board.seen; }, lose(name: string) { island.without(new Set([materialOf(name)])); }};
}
test('what is claimed was in the last picture', t => {
  const b = picture(t, {minutes: 10}), NIGHT: Partial<ChessLight> = {lanterns: 1, stars: 1, moon: 1, moonAt: [.62, .2, -.757]}; assert.deepEqual(b.seen(), {...NOTHING, glasses: true, swallow: true});
  assert.deepEqual(b.seen(NIGHT), {...NOTHING, glasses: true, swallow: true, lanterns: true}, 'nobody sees the sky from above the board'); assert.equal(b.seen({rain: .5}).rain, true);
  b.view.dive(4, 6, b.it.time); const down = b.seen(NIGHT); assert.equal(down.stars, true); assert.equal(down.moon, true); assert.equal(b.seen({...NIGHT, moonAt: [-.745, .1, .66]}).moon, false, 'behind whoever looks');
  // Here no piece is in the way, only the foot of one of the far hills.
  const over = (high: number): Partial<ChessLight> => ({...NIGHT, moonAt: [Math.sin(.7) * Math.cos(high), Math.sin(high), -Math.cos(.7) * Math.cos(high)]}); assert.equal(b.seen(over(.05)).moon, false, 'behind a hill'); assert.equal(b.seen(over(.1)).moon, true, 'above it');
  assert.equal(b.seen({...NIGHT, clouds: [.4, .1, 1, .9]}).stars, false); assert.equal(b.seen({...NIGHT, stars: 0}).stars, false);
  b.lose('stars'); b.lose('sky'); b.lose('sea'); assert.deepEqual([b.seen(NIGHT).stars, b.seen(NIGHT).moon], [false, false]); b.view.rise(b.it.time); assert.deepEqual([b.seen({rain: 1}).rain, b.seen(NIGHT).lanterns], [false, true]);
  t.mock.method(console, 'warn', () => {}); b.glasses.frame = () => { throw new Error('no glass'); }; b.seen(); assert.equal(b.seen().glasses, false); b.swallow.group.removeFromParent(); assert.equal(b.seen().swallow, false);
  assert.equal(b.seen().anchors, false); b.it.play.resign(); assert.equal(b.seen().anchors, true);
});

const HALF_ROUND = Math.PI / .006;   // px of a drag beside a piece
const STORM: Partial<ChessLight> = {lanterns: 1, rain: .9, stars: 1, moon: 1, moonAt: [.62, .2, -.757]};
test('nothing is claimed that is out of the picture, wherever one looks', t => {
  const b = picture(t, {minutes: 10}), now = () => b.it.time, middle = {x: 400, y: 300};
  assert.deepEqual(b.seen(STORM), {...NOTHING, glasses: true, swallow: true, lanterns: true, rain: true}, 'the whole board');
  b.view.zoom(3.5, middle, undefined, now()); assert.deepEqual(b.seen(STORM), NOTHING, 'nothing but squares'); assert.match(chessWords(b.it.play, b.seen(STORM)), /The game is timed, and your clock is running\./);
  b.view.whole(now()); assert.equal(b.seen(STORM).rain, true);
  // Beside a piece the rain's rings are too fine to be drawn, and the swallow is behind whoever looks.
  b.view.dive(28, 1, now()); const ahead = b.seen(STORM); assert.deepEqual([ahead.rain, ahead.swallow, ahead.stars, ahead.moon], [false, false, true, true]);
  b.view.turn(HALF_ROUND, 0, now()); const about = b.seen(STORM); assert.deepEqual([about.rain, about.moon], [false, false]); b.view.rise(now()); assert.equal(b.seen(STORM).swallow, true);
});
test('in a drizzle rain is claimed only over enough of the sea to have a ring in it', t => {
  const b = picture(t), at = (rain: number) => b.seen({rain}).rain; for (const rain of [.07, .3, .9]) assert.equal(at(rain), true, `${rain} round the whole box`);
  b.cover(0, 30, 800, 570); assert.deepEqual([.07, .11, .9].map(at), [false, false, true], 'above the card');
});
test('a lantern or the swallow is claimed only where it shows', t => {
  const b = picture(t), lit = {lanterns: 1};
  // In one near corner of the box, close to, there are lanterns, and in the other the bird as well.
  for (const [corner, lanterns, swallow] of [[{x: 40, y: 560}, true, false], [{x: 760, y: 560}, true, true], [{x: 400, y: 300}, false, false]] as const) { b.view.zoom(2, corner, undefined, b.it.time); const seen = b.seen(lit); assert.deepEqual([seen.lanterns, seen.swallow], [lanterns, swallow], JSON.stringify(corner)); b.view.whole(b.it.time); }
});
test('the card hides what is under it, and what shows beside it counts', t => {
  const b = picture(t, {minutes: 10}); assert.deepEqual(b.seen(STORM), {...NOTHING, glasses: true, swallow: true, lanterns: true, rain: true}); b.cover(0, 0, 800, 300); assert.deepEqual(b.seen(STORM), {...NOTHING, swallow: true, lanterns: true, rain: true}, 'the glasses are under it');
  b.cover(0, 300, 800, 300); assert.deepEqual(b.seen(STORM), {...NOTHING, glasses: true, lanterns: true, rain: true}, 'and here the swallow'); b.cover(0, 0, 800, 600); assert.deepEqual(b.seen(STORM), NOTHING);
});
test('no stars are out where cloud hides nearly all of them', t => {
  const b = picture(t, {textures: paintTextures(THREE)}), over = (cloud: number, rain: number): Partial<ChessLight> => ({stars: 1, clouds: cloudsOver({cloud, rain}, [0, 0, 0, 0])}); b.view.dive(4, 6, b.it.time);
  assert.equal(b.seen(over(.1, 0)).stars, true); assert.equal(b.seen(over(.28, 0)).stars, true); for (let i = 0; i < 12; i++) { for (const [cloud, rain] of [[.76, .97], [.9, .8]] as const) assert.equal(b.seen(over(cloud, rain)).stars, false, `${i}`); assert.equal(b.seen(over(0, 0)).stars, true); b.view.turn(HALF_ROUND / 6, 0, b.it.time); }
});
test('looking about changes what can be read and announces nothing', t => {
  const b = picture(t, {minutes: 10}), told: string[] = [], announced: string[] = [], scene = new SceneDescriber({describe: text => told.push(text), announce: text => announced.push(text)}), show = () => ({ship: SHIP, chess: chessWords(b.it.play, b.seen(STORM))});
  scene.update(SNAPSHOT, 0, show()); const {length} = announced; b.view.zoom(3.5, {x: 400, y: 300}, undefined, b.it.time); assert.equal(scene.rendered(SNAPSHOT, 1, show()), true); assert.doesNotMatch(told.at(-1) ?? '', /lantern|rain|swallow|sandglass/i); assert.equal(announced.length, length);
});

test('the ordinary text aboard gives way to it, and is back when the box is folded', () => {
  const at = (chess: string | null, more: object = {}) => sceneText(SNAPSHOT, 0, {ship: SHIP, things: 'A shell lies near.', chess, ...more}), {description, announcement} = at('It is your move.');
  assert.match(description, /^Inside the captain's chess box\. It is your move\./); assert.doesNotMatch(description, /Aboard|WASD|shell|cabin\./i); assert.equal(announcement, 'Inside the captain\'s chess box.');
  assert.match(at(null).description, /^Aboard the Celestial/); assert.match(at('It is your move.', {study: 'night', paused: true, disconnected: true}).announcement, /^Private light study\. Inside the captain's chess box\. View paused\. Connection lost\.$/);
});

test('a move changes what can be read and is not read out by itself, which the board does already', () => {
  const described: string[] = [], announced: string[] = [], scene = new SceneDescriber({describe: text => described.push(text), announce: text => { if (text !== announced.at(-1)) announced.push(text); }}), show = (chess: string | null) => ({ship: SHIP, chess});
  scene.update(SNAPSHOT, 0, show('It is your move.')); for (const [i, chess] of ['The cook is to move.', 'It is your move.', 'The game is over.'].entries()) { assert.equal(scene.rendered(SNAPSHOT, i, show(chess)), true); assert.equal(scene.rendered(SNAPSHOT, i, show(chess)), false); assert.match(described.at(-1) ?? '', new RegExp(chess)); scene.update(SNAPSHOT, i, show(chess)); }
  assert.deepEqual(announced, ['Inside the captain\'s chess box.']); scene.update(SNAPSHOT, 9, show(null)); assert.equal(announced.length, 2);
});

test('the page has words of it only while the island is what is seen', t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const chess = {covers: false, skip() {}, world: {describe: () => 'It is your move.', hear() {}, play: {hold() {}}}}, view = {chessStage: 'arriving' as string | null, chess: chess as typeof chess | null};
  const page = new ChessPage({view: () => view, dialogOpen: () => false, cue() {}, window: new EventTarget(), document: {body: {classList: {toggle() {}}}, activeElement: null, querySelector: () => null}} as unknown as ConstructorParameters<typeof ChessPage>[0]);
  assert.equal(page.describe(), null); chess.covers = true; assert.equal(page.describe(), 'It is your move.'); Object.assign(chess.world, {describe() { throw new Error('no'); }}); for (let i = 0; i < 9; i++) assert.equal(page.describe(), null); assert.equal(warn.mock.callCount(), 1, 'and complains of it only once'); view.chess = null; assert.equal(page.describe(), null);
  assert.equal(boardOf(played('e2e4')).turn, 1); assert.equal(moveText(played('e2e4').moves[0]), 'e2e4');
});
