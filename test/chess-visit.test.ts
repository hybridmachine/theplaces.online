import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {CHESS_KEY, boxToShip} from '../shared/lakeside-chess.ts';
import {deckHeight} from '../shared/ship-plan.ts';
import {required} from '../shared/guards.ts';
import {ChessPage} from '../public/chess-page.ts';
import {ChessVisit, arrivalEye, visitorsEye, type Stage} from '../public/space/chess-visit.ts';
import {HOME, nestEye, onScreen, type Eye} from '../public/space/chess/camera.ts';
import {ChessMemory} from '../public/space/chess/memory.ts';
import {canOpenChess} from '../public/space/chess/index.ts';
import {lookThrough} from '../public/space/chess/table.ts';
import {toThree} from '../public/space/geometry.ts';
import {createPassage} from '../public/space/passage.ts';
import {shipHome} from '../public/space/place-memory.ts';
import {SpaceView, verticalFov} from '../public/space/space-view.ts';
import {LATEST} from '../public/space/ship-transition.ts';
import {Travel} from '../public/space/travel.ts';
import {LAKESIDE_DRESSING as D} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {browser, kept, stored, table} from './chess-table.ts';

const SCREENS = [[1280, 800], [390, 844]] as const, CUT = .45, ARRIVAL = 4000, LEAVING = 1200, FADE = 350;
const STANDING = {surface: 'living', position: [2.1, .4], yaw: -1.2, pitch: -.35};
const CORNERS = [[-4, 0, -4], [4, 0, -4], [4, 0, 4], [-4, 0, 4]] as const;
const inCabin = (point: readonly [number, number, number]) => toThree(boxToShip(point));
const px = (eye: Eye, [width, height]: readonly [number, number], point: [number, number, number]) => { const [x, y] = onScreen(eye, width / height, point); return [(x + 1) / 2 * width, (1 - y) / 2 * height]; };
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(done => setImmediate(done)); };

let clock = 1000;
type Lens = {display: {position: number[]; eyeHeight: number; yaw: number; pitch: number}};
interface Shown {way: 'cabin' | 'deck'; seconds?: number; eye?: Eye & {risen?: number; framed?: number}; lens?: Lens}
interface World {disposed: number; steps: string[]; escapes: number}
/**
 * A visitor in the great cabin with everything heavy made up: the ship and the chess world only note what they were asked to draw. The view, the
 * visit and the page are the real ones, and the clock moves when `tick` moves it.
 */
function aboard(t: TestContext, {motion = true, load, storage = browser(), size = SCREENS[0]}: {motion?: boolean; load?: () => Promise<unknown>; storage?: ReturnType<typeof browser>; size?: readonly [number, number]} = {}) {
  t.mock.method(performance, 'now', () => clock);
  const drawn: Shown[] = [], lids: {open: number; waiting: boolean}[] = [], notes: unknown[] = [], stages: (Stage | null)[] = [], worlds: (World & {play: ReturnType<typeof table>['play']})[] = [], warnings: unknown[] = [];
  t.mock.method(console, 'warn', (...args: unknown[]) => { warnings.push(args); });
  const world = () => {
    const it = table({storage, slow: true}), made: World & Record<string, unknown> & {play: typeof it.play} = {
      disposed: 0, steps: [], escapes: 0, play: it.play, metrics: {},
      eye: nestEye(HOME, size[0] / size[1]), warm() { made.steps.push('warm'); }, draw({motionSeconds: seconds}: {motionSeconds: number}, eye?: Shown['eye']) { drawn.push({way: 'deck', eye, seconds}); },
      resize() { made.steps.push('resize'); }, use(on: boolean) { made.steps.push(on ? 'use' : 'rest'); }, focus() { made.steps.push('focus'); }, back: () => made.escapes-- > 0, hear() {}, describe: () => '', dispose() { made.disposed++; it.play.dispose(); }
    };
    worlds.push(made); return made;
  };
  const module = {openChess: async () => world()}, controls = {state: {mode: 'walking', helm: .3}, back: () => { throw new Error('the ship was asked to step back'); }};
  const preview = {
    pose: structuredClone(STANDING), controls, nav: {cancel() {}, walking: false}, chessBox: {set(to: {open: number; waiting: boolean}) { lids.push(to); }},
    draw(frame: {eye?: Lens}) { drawn.push({way: 'cabin', lens: frame.eye}); return []; }, step: (keys: {forward: number}) => { if (keys.forward) preview.pose.position[0] += .1; }, pick: () => { throw new Error('the deck was tapped'); }, path: {cut: true}, dispose() {}
  };
  const view = Object.assign(Object.create(SpaceView.prototype), {
    shipPreview: preview, openingShip: null, chess: null, openingChess: null, chessError: false, storage, motion, shown: true, failed: false, disposed: false, space: {eyeHeight: 1.6}, inside: {}, interior: {}, openings: {}, renderer: {}, life: {},
    state: {place: 'ship', ...structuredClone(STANDING), home: {place: 'cabin'}}, camera: {fov: verticalFov(size[0] / size[1]), aspect: size[0] / size[1]}, look: [0, 0], looked: false, ghost: null, lastStep: null, passage: null,
    canvas: {getBoundingClientRect: () => ({left: 0, top: 0, width: size[0], height: size[1]})}, memory: {note(...args: unknown[]) { notes.push(args); }, flush() {}}, keys: {input: () => ({forward: 1}), moving: () => true, release() {}},
    loadChess: async () => ({ChessVisit: class extends ChessVisit { constructor(host: ConstructorParameters<typeof ChessVisit>[0], options: ConstructorParameters<typeof ChessVisit>[1]) { super(host, {...options, load: load ?? (async () => module)} as ConstructorParameters<typeof ChessVisit>[1]); } }})
  });
  // What `keepGhost` leaves behind, with no canvas to copy.
  const ghosts: {style: {opacity: string}}[] = [];
  const moment: {stale?: boolean; paused?: boolean; motionSeconds?: number} = {};
  const frame = () => {
    view.step(); view.drawTable(); const ids = view.drawAboard({tier: 'full', motionSeconds: clock / 1000, ...moment});
    if (view.ghost && !view.ghost.tried) { const node = {style: {opacity: '1'}, width: 1, height: 1, remove() {}}; view.ghost = {node, tried: true}; ghosts.push(node); }
    if (stages.at(-1) !== view.chessStage) stages.push(view.chessStage);
    return ids;
  };
  const tick = async (ms: number, each = () => {}) => { for (const end = clock + ms; clock < end;) { clock = Math.min(end, clock + 25); frame(); each(); await settle(); } };
  const press = async () => { void view.openChess(); await settle(); };
  return {moment, view, preview, storage, drawn, lids, notes, stages, worlds, warnings, ghosts, world, tick, frame, press, async inside() { await press(); await tick(ARRIVAL + 600); assert.equal(view.chessStage, 'inside'); return required(worlds.at(-1), 'a world'); }};
}

/** Keys and presses reach the window on the way down, then what they are aimed at if nothing has stopped them. */
function page(view: unknown) {
  const window = new EventTarget(), marks = new Set<string>(), body = {classList: {toggle(name: string, on: boolean) { if (on) marks.add(name); else marks.delete(name); }}};
  const asked: string[] = [], button = {focus() { asked.push('the box'); }}, document = {body, activeElement: null, querySelector: (selector: string) => selector.includes('chess') ? button : null};
  let dialog = false;
  const chessPage = new ChessPage({view: () => view, dialogOpen: () => dialog, cue() {}, window, document} as unknown as ConstructorParameters<typeof ChessPage>[0]);
  const send = (type: string, props: object = {}, {control = false, at = performance.now()} = {}) => {
    const event = Object.assign(new Event(type, {cancelable: true}), props); let through = true;
    Object.defineProperties(event, {timeStamp: {value: at}, target: {value: {closest: () => control ? {} : null}}, stopImmediatePropagation: {value: () => { through = false; }}});
    window.dispatchEvent(event); return through;
  };
  return {chessPage, marks, asked, send, blur: () => window.dispatchEvent(new Event('blur')), dialog(open: boolean) { dialog = open; }};
}

test('the cut can\'t be seen', async t => {
  for (const size of SCREENS) for (const pose of [STANDING, {...STANDING, position: [2.5, -1], yaw: 2.4, pitch: .3}, {...STANDING, position: [1.6, 1.4], yaw: 3.9}]) {
    const aspect = size[0] / size[1], from = visitorsEye(pose, 1.6, verticalFov(aspect)), before = arrivalEye(CUT - 1e-7, from, aspect), after = arrivalEye(CUT, from, aspect);
    assert.equal(before.place, 'cabin'); assert.equal(after.place, 'deck');
    for (const corner of CORNERS) {
      const cabin = px(before.eye, size, inCabin(corner)), deck = px(after.eye, size, [...corner]);
      assert.ok(Math.hypot(cabin[0] - deck[0], cabin[1] - deck[1]) < .5, `${cabin} is not ${deck}`);
      assert.ok(deck[0] > 0 && deck[0] < size[0] && deck[1] > 0 && deck[1] < size[1], `the board is all on the screen: ${deck}`);
    }
    // It sets out from the visitor's own eye.
    const start = arrivalEye(0, from, aspect); assert.equal(start.place, 'cabin'); start.eye.position.forEach((v, i) => assert.ok(Math.abs(v - from.position[i]) < 1e-9));
    const [x, y] = onScreen(start.eye, aspect, from.target); assert.ok(Math.hypot(x, y) < 1e-6);
  }
  // And as the two are really drawn: the ship's camera is told a place, a heading and a pitch, and the chess camera which part of the window to fill.
  for (const size of SCREENS) {
    const {drawn, tick, press} = aboard(t, {size}), aspect = size[0] / size[1]; await press(); await tick(ARRIVAL * .6);
    const at = drawn.findIndex(({way}) => way === 'deck'), cabin = drawn[at - 1], deck = required(drawn[at].eye, 'an eye'); assert.equal(cabin.way, 'cabin');
    const lens = required(cabin.lens, 'the eye the ship was drawn from'), ship = new THREE.PerspectiveCamera(verticalFov(aspect), aspect, .04, 120), chess = new THREE.PerspectiveCamera();
    ship.position.set(...toThree([...lens.display.position, deckHeight('living', lens.display.position[0]) + lens.display.eyeHeight])); ship.rotation.set(lens.display.pitch, -lens.display.yaw, 0, 'YXZ'); ship.updateMatrixWorld();
    assert.equal(deck.framed, 0); lookThrough(chess, deck, {left: 0, top: 0, right: size[0], bottom: size[1]}, size[0], size[1]); chess.updateMatrixWorld();
    for (const corner of CORNERS) {
      const a = new THREE.Vector3(...inCabin(corner)).project(ship), b = new THREE.Vector3(...corner).project(chess);
      assert.ok(Math.hypot((a.x - b.x) * size[0], (a.y - b.y) * size[1]) / 2 < .5, `${a.toArray()} is not ${b.toArray()}`);
    }
    t.mock.restoreAll();
  }
});

test('the arrival never jumps, and ends where the game is played from', () => {
  for (const [width, height] of SCREENS) {
    const aspect = width / height, from = visitorsEye(STANDING, 1.6, verticalFov(aspect)); let last = arrivalEye(0, from, aspect);
    for (let t = .005; t <= 1; t += .005) {
      const next = arrivalEye(t, from, aspect), squares = next.place === 'cabin' ? 1 / .053 : 1;
      if (next.place === last.place) assert.ok(Math.hypot(...next.eye.position.map((v, i) => v - last.eye.position[i])) * squares < 1.2, `at ${t}`);
      last = next;
    }
    const {eye} = arrivalEye(1, from, aspect), home = nestEye(HOME, aspect); for (const key of ['position', 'target'] as const) eye[key].forEach((v, i) => assert.ok(Math.abs(v - home[key][i]) < 1e-9));
  }
});

test('it takes about four seconds to arrive, by way of the lid, and little more than one to leave', async t => {
  const {view, lids, drawn, stages, storage, tick, press} = aboard(t); await press(); let shown = 0; await tick(ARRIVAL - 200, () => { shown += 25; });
  assert.equal(view.chessStage, 'arriving'); await tick(700); assert.equal(view.chessStage, 'inside'); assert.ok(lids[0].open < .05); assert.ok(lids.some(({open}) => open > .3 && open < .7)); assert.equal(lids.at(-1)?.open, 1);
  const risen = drawn.flatMap(({way, eye}) => way === 'deck' && eye?.risen !== undefined ? [eye.risen] : []); assert.ok(risen[0] === 0 && risen.at(-1) === 1 && risen.every((r, i) => !i || r >= risen[i - 1]), 'the pieces come up out of the velvet');
  storage.setItem(CHESS_KEY, required(browser(kept('e2e4')).getItem(CHESS_KEY), 'a game')); const before = drawn.length; view.foldChess(); await tick(LEAVING - 100); assert.equal(view.chessStage, 'leaving'); await tick(700); assert.equal(view.chessStage, null); assert.equal(view.chess, null);
  assert.deepEqual(lids.at(-1), {open: 0, waiting: true}, 'and the box is left ajar'); assert.equal(drawn.slice(before).findIndex(({way}) => way === 'cabin') > 5, true); assert.deepEqual(stages.filter(Boolean), ['preparing', 'arriving', 'inside', 'leaving'].slice(stages.includes('preparing') ? 0 : 1)); assert.equal(shown > 3000, true);
});

test('with reduced motion there is one short fade each way', async t => {
  const {view, drawn, lids, ghosts, tick, press} = aboard(t, {motion: false}); await press(); await tick(50); assert.equal(ghosts.length, 1); assert.equal(drawn[0].way, 'cabin'); assert.equal(drawn[0].lens, undefined, 'the cabin as they stood in it');
  await tick(FADE / 2); assert.equal(view.chessStage, 'arriving'); assert.ok(Number(ghosts[0].style.opacity) > .2 && Number(ghosts[0].style.opacity) < .8); await tick(FADE); assert.equal(view.chessStage, 'inside'); assert.equal(view.ghost, null);
  assert.ok(drawn.filter(({way}) => way === 'deck').every(({eye}) => eye === undefined), 'nothing flies'); assert.ok(lids.every(({open}) => open === 0));
  view.foldChess(); await tick(50); assert.equal(ghosts.length, 2); await tick(FADE + 100); assert.equal(view.chessStage, null); assert.equal(view.ghost, null); assert.equal(drawn.at(-1)?.way, 'cabin');
});

test('whoever asks for less motion on the way is there after one fade', async t => {
  for (const when of [300, 1500, ARRIVAL * CUT + 100, 3000]) {
    const {view, drawn, tick, press} = aboard(t); await press(); await tick(when); assert.equal(view.chessStage, 'arriving'); view.motion = false; await tick(50); const {length} = drawn;
    await tick(FADE + 100); assert.equal(view.chessStage, 'inside', `at ${when}`); assert.equal(view.ghost, null); assert.ok(drawn.slice(length).every(({way, eye}) => way === 'deck' && eye === undefined), 'nothing flies');
    t.mock.restoreAll();
  }
});

test('any key or tap skips the arrival', async t => {
  const starts: [string, object][] = [['keydown', {key: ' '}], ['keydown', {key: 'Escape'}], ['pointerdown', {pointerId: 1}]];
  for (const when of [300, 1500, 2100, 3900]) for (const [type, props] of starts) {
    const {view, tick, press} = aboard(t), {chessPage, send} = page(view); await press(); await tick(when, () => chessPage.sync()); assert.equal(view.chessStage, 'arriving');
    assert.equal(send(type, props), false, 'it goes no further'); await tick(50, () => chessPage.sync()); assert.equal(view.chessStage, 'inside', `${type} at ${when}`);
    // The rest of the same press, and the second tap of a double one, are not for the board or its buttons either.
    if (type === 'pointerdown') { assert.equal(send('pointerup', {pointerId: 1}), false); assert.equal(send('click', {pointerId: 1, detail: 1}), false); assert.equal(send('pointerdown', {pointerId: 1}), false); assert.equal(send('click', {pointerId: 1, detail: 2}), false); }
    else assert.equal(send('keydown', {...props, repeat: true}), false);
    await tick(600, () => chessPage.sync()); assert.equal(view.chessStage, 'inside'); assert.equal(view.chess.world.play.moves.length, 0); assert.equal(send(type, props), true, 'and then the board has them back');
    t.mock.restoreAll();
  }
  // Safari's click doesn't say which finger it was. One made by the keyboard counts no presses, and is meant.
  for (const detail of [1, 0]) {
    const {view, tick, press} = aboard(t), {chessPage, send} = page(view); await press(); await tick(300, () => chessPage.sync()); send('pointerdown', {pointerId: 1}); await tick(50, () => chessPage.sync()); assert.equal(view.chessStage, 'inside');
    send('pointerup', {pointerId: 1}); assert.equal(send('click', {detail}), detail === 0); t.mock.restoreAll();
  }
  // Holding down the key that opened the box is no wish to skip, and the page's own buttons still work.
  const {view, tick, press} = aboard(t), {chessPage, send} = page(view); await press(); await tick(300, () => chessPage.sync()); assert.equal(send('keydown', {key: 'Enter', repeat: true}), false); assert.equal(send('keydown', {key: 'Shift'}), true); assert.equal(send('pointerdown', {pointerId: 1}, {control: true}), true);
  await tick(50, () => chessPage.sync()); assert.equal(view.chessStage, 'arriving');
  // Leaving is hurried in the same way, and nothing on the deck is walked to.
  await tick(ARRIVAL + 600, () => chessPage.sync()); view.foldChess(); await tick(100, () => chessPage.sync()); assert.equal(send('pointerdown', {pointerId: 2}), false); await tick(350, () => chessPage.sync()); assert.equal(view.chessStage, null); assert.equal(send('pointerup', {pointerId: 2}), false);
});

test('one press of Escape does one thing, however long it is held', async t => {
  const ESCAPE = {key: 'Escape', code: 'Escape'}, HELD = {...ESCAPE, repeat: true};
  /** The page's own answer to Escape, for whatever gets as far as that. */
  const cabin = (motion = true) => {
    const it = aboard(t, {motion}), {view} = it, on = page(view); let ship = 0;
    const press = (props: object) => { const through = on.send('keydown', props); if (through) { if (!view.chessStage) ship++; else if (!('repeat' in props)) view.foldChess(); } return through; };
    return {...it, ...on, escape: press, get ship() { return ship; }, async hold(ms: number) { press(ESCAPE); await it.tick(ms, () => { on.chessPage.sync(); press(HELD); }); }};
  };
  for (const motion of [true, false]) {
    const it = cabin(motion); await it.inside(); it.chessPage.sync(); await it.hold(2500); assert.equal(it.view.chessStage, null); assert.equal(it.ship, 0, 'held from inside'); it.send('keyup', ESCAPE); it.escape(ESCAPE); assert.equal(it.ship, 1, 'the next press is the ship\'s'); t.mock.restoreAll();
    const early = cabin(motion); await early.press(); assert.equal(early.view.chessStage, 'preparing'); await early.hold(900); assert.equal(early.view.chessStage, null); assert.equal(early.ship, 0, 'held while it is made ready'); early.send('keyup', ESCAPE); early.escape(ESCAPE); assert.equal(early.ship, 1); t.mock.restoreAll();
    const late = cabin(motion); await late.inside(); late.view.foldChess(); await late.tick(50, () => late.chessPage.sync()); assert.equal(late.view.chessStage, 'leaving'); await late.hold(2500); assert.equal(late.view.chessStage, null); assert.equal(late.ship, 0, 'held on the way out'); t.mock.restoreAll();
  }
  // A key pressed while the box was opening does nothing aboard if that fails, until it is let go of. Others pressed since don't change that.
  const it = cabin(); await it.press(); it.send('keydown', {key: 'w', code: 'KeyW'}); it.send('keydown', {key: 'Shift', code: 'ShiftLeft'}); it.view.leaveChess(new Error('no')); assert.equal(it.view.chessStage, null);
  assert.equal(it.send('keydown', {key: 'W', code: 'KeyW', repeat: true}), false); it.send('keyup', {key: 'w', code: 'KeyW'}); assert.equal(it.send('keydown', {key: 'w', code: 'KeyW'}), true); assert.equal(it.send('keydown', {key: 'w', code: 'KeyW', repeat: true}), true);
});

test('a key whose release was never heard is not held against the next press', async t => {
  const W = {key: 'w', code: 'KeyW'}, start = async () => { const it = aboard(t), on = page(it.view); await it.press(); await it.tick(300, () => on.chessPage.sync()); assert.equal(on.send('keydown', W), false, 'it skips the way in'); await it.tick(600, () => on.chessPage.sync()); assert.equal(it.view.chessStage, 'inside'); return {...it, ...on}; };
  // Shift, pressed meanwhile, gives the key another name on the way up.
  const shifted = await start(); assert.equal(shifted.send('keyup', {key: 'W', code: 'KeyW'}), false); assert.equal(shifted.send('keyup', W), true); t.mock.restoreAll();
  const pressed = await start(); assert.equal(pressed.send('keydown', W), true); assert.equal(pressed.send('keyup', W), true, 'a fresh press has its own release'); t.mock.restoreAll();
  const away = await start(); away.blur(); assert.equal(away.send('keyup', W), true, 'the window was left and come back to');
});

test('playing changes no pose', async t => {
  const it = aboard(t), {view, preview, storage, tick} = it, was = structuredClone({pose: preview.pose, state: view.state, controls: preview.controls.state}), {play} = await it.inside();
  play.begin({opponent: 'boy', minutes: 0, warnings: false}); play.tap(12); play.tap(28); assert.equal(play.moves.length, 1); await tick(500);
  assert.deepEqual({pose: preview.pose, state: view.state, controls: preview.controls.state}, was); assert.equal(it.notes.length, 0, 'nor is a place noted');
  // A reload finds the place as it was kept before, and the game waiting.
  assert.equal(stored(storage).game.moves.length, 1); view.foldChess(); while (view.chessStage) await tick(25); assert.equal(it.lids.at(-1)?.waiting, true); assert.deepEqual({pose: preview.pose, controls: preview.controls.state}, {pose: was.pose, controls: was.controls});
  view.step(); assert.notDeepEqual(preview.pose, was.pose, 'and then they can walk again');
});

test('the page knows it\'s inside', async t => {
  const it = aboard(t), {view, preview, drawn, tick, press} = it, seen = new Set<string>(); assert.equal(view.captureKind, 'ship');
  const check = () => {
    const stage: Stage | null = view.chessStage; if (!stage) return; seen.add(stage); assert.equal(view.captureKind, null, stage);
    assert.equal(view.tapBottle(10, 10), false); assert.equal(view.walkToScreen(10, 10), false); view.lookBy(30, 30); assert.deepEqual(view.look, [0, 0]); assert.deepEqual(preview.pose, STANDING);
  };
  let arrive = () => {}; const slow = new Promise<void>(done => { arrive = done; }), held = aboard(t, {load: async () => { await slow; return {openChess: async () => ({})}; }}); await held.press(); held.frame(); assert.equal(held.view.chessStage, 'preparing'); assert.equal(held.view.captureKind, null); held.view.foldChess(); assert.equal(held.view.chessStage, null); arrive();
  await press(); check(); const {view: page_, chessPage, marks, asked, dialog} = {view, ...page(view)}; await tick(ARRIVAL + 600, () => { chessPage.sync(); check(); }); const world = required(it.worlds[0], 'a world');
  assert.equal(marks.has('at-chess'), true); assert.ok(world.steps.includes('focus')); const ships = drawn.filter(({way}) => way === 'cabin').length; await tick(300); assert.equal(drawn.filter(({way}) => way === 'cabin').length, ships, 'the ship is not drawn'); assert.deepEqual(page_.drawAboard({}), []);
  // About and Field notes stop the clock, whether or not a frame of the game is drawn.
  world.play.begin({opponent: 'boy', minutes: 10, warnings: false}); dialog(true); chessPage.sync(); world.play.tryMove(12, 28); assert.equal(world.play.moves.length, 0); dialog(false); chessPage.sync(); world.play.tryMove(12, 28); assert.equal(world.play.moves.length, 1);
  world.escapes = 2; view.foldChess(); view.foldChess(); assert.equal(view.chessStage, 'inside', 'first whatever is open there'); view.foldChess(); assert.equal(view.chessStage, 'leaving'); view.foldChess(); await tick(LEAVING + 600, () => { check(); chessPage.sync(); });
  assert.deepEqual([...seen].filter(stage => stage !== 'preparing'), ['arriving', 'inside', 'leaving']); assert.equal(view.shipPreview, preview, 'still aboard'); assert.equal(marks.has('at-chess'), false); assert.deepEqual(asked, ['the box']); assert.equal(view.captureKind, 'ship');
});

test('leaving while it loads', async t => {
  // At each place where it waits: for the first module, for the second, and for the world.
  let go: (() => void)[] = []; const wait = () => new Promise<void>(done => { go.push(done); }); let signal: AbortSignal | undefined;
  const it = aboard(t, {load: async () => { await wait(); return {openChess: async (_: unknown, __: unknown, options: {signal: AbortSignal}) => { ({signal} = options); await wait(); return it.world(); }}; }}), {view, worlds, tick, press} = it, own = view.loadChess;
  view.loadChess = async () => { await wait(); return own(); };
  for (const steps of [0, 1, 2]) {
    go = []; await press(); for (let i = 0; i < steps; i++) { required(go.shift(), 'a wait')(); await settle(); } assert.equal(view.chessStage, 'preparing');
    view.foldChess(); assert.equal(view.chessStage, null, `after ${steps}`); while (go.length) { required(go.shift(), 'a wait')(); await settle(); } await tick(500); assert.equal(view.chessStage, null); assert.equal(view.chess, null); assert.equal(view.chessError, false, 'which is no failure');
  }
  assert.equal(signal?.aborted, true); assert.equal(worlds.length, 1); assert.equal(worlds[0].disposed, 1); assert.deepEqual(it.warnings, []); assert.ok(it.drawn.every(({way}) => way === 'cabin'));
});

test('a failure leaves you in the cabin', async t => {
  const Was = globalThis.Worker; t.after(() => { globalThis.Worker = Was; });
  const later = browser(); later.setItem(CHESS_KEY, JSON.stringify({version: 99})); const {signal} = new AbortController();
  Reflect.deleteProperty(globalThis, 'Worker'); assert.throws(() => canOpenChess(new ChessMemory({storage: browser()})), /Worker/); Object.assign(globalThis, {Worker: class {}});
  assert.throws(() => canOpenChess(new ChessMemory({storage: later})), /later version/); assert.doesNotThrow(() => canOpenChess(new ChessMemory({storage: browser()}))); assert.doesNotThrow(() => canOpenChess(new ChessMemory({storage: null})));
  const no = (why: string) => ({openChess: async () => { throw new Error(why); }}), fine = {openChess: async () => it.world()}; let next: () => Promise<unknown> = async () => fine;
  const it = aboard(t, {load: () => next()}), {view, preview, worlds, tick, press} = it, own = view.loadChess;
  for (const [why, fail] of Object.entries({
    'a rejected import': async () => { throw new TypeError('blocked'); }, 'no Worker': async () => no('Worker'), 'a locked record': async () => no('a later version'),
    'a scene that throws': async () => ({openChess: async () => Object.assign(it.world(), {draw() { throw new Error('a shader'); }})}), 'a warm-up that throws': async () => ({openChess: async () => Object.assign(it.world(), {warm() { throw new Error('a shader'); }})})
  })) {
    view.chessError = false; next = fail; await press(); await tick(ARRIVAL); assert.equal(view.chessStage, null, why); assert.equal(view.chessError, true, why); assert.equal(view.chessReason, 'The chess set won\'t open just now.', why); assert.equal(view.shipPreview, preview, why); assert.equal(it.drawn.at(-1)?.way, 'cabin'); assert.equal(view.ghost, null, why);
  }
  view.chessError = false; view.loadChess = async () => { throw new TypeError('blocked'); }; await press(); assert.equal(view.chessStage, null); assert.equal(view.chessError, true); view.loadChess = own;
  assert.ok(worlds.length === 2 && worlds.every(world => world.disposed === 1)); assert.equal(signal.aborted, false);
  // Then it opens after all.
  next = async () => fine; await it.inside(); assert.equal(view.chessError, false);
});

test('a part that never comes is given up after a while, and the box can be opened again', async t => {
  let come: ((part: unknown) => void) | null = null, silent = true; const never = () => new Promise<unknown>(done => { come = done; }), whole = {openChess: async () => it.world()};
  const it = aboard(t, {load: () => silent ? never() : Promise.resolve(whole)}), {view, press} = it, own = view.loadChess; t.mock.timers.enable({apis: ['setTimeout']}); const pass = async (ms: number) => { t.mock.timers.tick(ms); await settle(); };
  for (const way of ['the set', 'the way into it', 'what the page needs']) {
    view.chessError = false; if (way === 'the way into it') view.loadChess = never; else if (way !== 'the set') { view.loadChess = own; view.readyChess = never; }
    await press(); await pass(LATEST - 1); assert.equal(view.chessStage, 'preparing', way); await pass(1); assert.equal(view.chessStage, null, way); assert.equal(view.chess, null); assert.equal(view.chessError, true); assert.equal(view.chessReason, 'The chess set won\'t open just now.');
    // It comes after all, when nobody is waiting for it any more.
    required<(part: unknown) => void>(come, way)(way === 'the set' ? whole : {}); await settle(); assert.equal(view.chessStage, null); assert.equal(it.worlds.length, 0);
  }
  silent = false; view.readyChess = undefined; view.chessError = false; t.mock.timers.reset(); await it.inside(); assert.equal(view.chessError, false);
});

test('an engine that fails puts them back in the cabin, and says why', async t => {
  const it = aboard(t), {view, tick} = it; await it.inside(); view.leaveChess(new (await import('../public/space/chess-visit.ts')).Stopped('The computer can\'t go on just now. Your game is kept.')); assert.equal(view.chessStage, 'leaving'); await tick(LEAVING + 600);
  assert.equal(view.chessStage, null); assert.equal(view.chessError, true); assert.match(view.chessReason, /computer can't go on/); assert.equal(it.worlds[0].disposed, 1);
});

test('a lost 3D view', async t => {
  const it = aboard(t), {view, storage} = it, {play} = await it.inside(); play.begin({opponent: 'cook', minutes: 10, warnings: false}); play.tryMove(12, 28); storage.removeItem(CHESS_KEY);
  let told = 0; view.onFailure = () => { told++; assert.equal(it.worlds[0].disposed, 1, 'before anybody is told'); }; view.loseContext(new Event('webglcontextlost', {cancelable: true})); assert.equal(told, 1);
  assert.equal(view.chess, null); assert.equal(view.chessStage, null); assert.equal(stored(storage).game.moves.length, 1); assert.equal(view.chessError, false);
  // And whoever leaves the ship, however it comes about, has left the game first.
  const other = aboard(t); await other.inside(); other.view.finishShip = SpaceView.prototype.finishShip; Object.assign(other.view, {flushPlace() {}, arrival: {position: [0, 0], yaw: 0, pitch: 0}, bottleCheck: null}); Object.assign(other.preview.controls, {liveSettings: {}, mooredLamp: 0});
  other.view.finishShip(); assert.equal(other.worlds[0].disposed, 1); assert.equal(other.view.chessStage, null);
});

// ——— With the objects that lead from place to place, and the map ———

const arrivalAt = (id: string) => required(MEMENTOS.find(m => m.id === id), id).arrive, FORK = arrivalAt('bell'), WATER = arrivalAt('stone');
const OAK = {skipped: [], setDoor() {}, update() {}};
/** The same visitor, standing still, with the ways between places open and the Old Oak still to be built. */
function able(t: TestContext, options: Parameters<typeof aboard>[1] = {}) {
  const it = aboard(t, options), {view, preview} = it, home = required(shipHome(I, null), 'Sky Room'), nothing = () => {};
  Object.assign(view, {space: S, arrival: S.arrival, treehouse: true, shipEnabled: true, interior: I, inside: {pending: [], furnished: true, skipped: [], buildNext: nothing, buildRest: nothing}, oakInside: null, canvas: {...view.canvas, style: {}}, yard: {setDoor: nothing, setOakDoor: nothing}, loadOak: nothing, loadOakPrints: nothing, flushPlace: nothing, bottleCheck: null,
    passage: createPassage({space: S, dressing: D, interior: I, motion: () => view.motion}), travel: new Travel(view, {clock: () => clock}), keys: {input: () => ({forward: 0, strafe: 0}), moving: () => false, release: nothing}});
  view.state.home = home; Object.assign(preview.controls, {liveSettings: {}, mooredLamp: 0});
  return it;
}

test('opening the chess box ends a journey still being made ready, and none begins until it is folded', async t => {
  for (const motion of [true, false]) {
    let arrive = () => {}; const slow = new Promise<void>(done => { arrive = done; }), it = able(t, {motion, load: async () => { await slow; return {openChess: async () => it.world()}; }}), {view, tick, press} = it, seen = new Set<string>();
    assert.equal(view.travel.go(FORK), true); await tick(200); assert.equal(view.travel.state, 'preparing');
    // The oak is there a moment after the box is pressed, and would have taken them away.
    await press(); view.oakInside = OAK; await tick(100); assert.equal(view.chessStage, 'preparing'); assert.equal(view.travel.state, null); assert.equal(view.passage.busy, false); assert.equal(view.travel.takeFailure(), false, 'the way is not closed');
    const refused = () => { const stage: Stage | null = view.chessStage; if (!stage) return; seen.add(stage); assert.equal(view.travel.go(FORK), false, stage); assert.equal(view.travel.state, null, stage); assert.equal(view.passage.busy, false, stage); };
    refused(); arrive(); await settle(); await tick(ARRIVAL + 600, refused); assert.equal(view.chessStage, 'inside'); view.foldChess(); await tick(LEAVING + 600, refused); assert.equal(view.chessStage, null); assert.equal(view.state.place, 'ship');
    assert.deepEqual([...seen], ['preparing', 'arriving', 'inside', 'leaving']); assert.equal(view.travel.go(FORK), true, 'and then they can go'); t.mock.restoreAll();
  }
});

test('the box does not open under a fade that is carrying them off, nor without the ship', async t => {
  const {view, tick, press} = able(t); view.oakInside = OAK; view.travel.go(FORK); view.tendTravel(); assert.equal(view.passage.busy, true); await press(); assert.equal(view.chessStage, null); assert.equal(view.travel.state, 'leaving');
  view.shipPreview = null; view.passage = null; await press(); assert.deepEqual([view.chess, view.chessStage, view.chessError], [null, null, false]); await tick(0);
});

test('whoever leaves the ship by a journey has left the game first, with it saved', async t => {
  const ways: Record<string, [string, (view: ReturnType<typeof able>['view']) => void]> = {'a journey': ['yard', view => view.arriveAt(WATER)], 'the way back': ['cabin', view => view.leaveShip()],
    'the way back, through the glass': ['ship', view => { Object.assign(view.shipPreview, {path: {cut: false}, atLanding: () => true}); view.leaveShip(); assert.equal(view.shipStage, 'returning'); }]};
  for (const [name, [place, leave]] of Object.entries(ways)) {
    const it = able(t), {view, storage} = it, {play} = await it.inside(), on = page(view); on.chessPage.sync(); assert.equal(on.marks.has('at-chess'), true);
    play.begin({opponent: 'cook', minutes: 10, warnings: false}); play.tryMove(12, 28); storage.removeItem(CHESS_KEY); leave(view);
    assert.equal(view.chessStage, null, name); assert.equal(it.worlds[0].disposed, 1, name); assert.equal(stored(storage).game.moves.length, 1, name); assert.equal(view.chessError, false, name);
    on.chessPage.sync(); assert.equal(on.marks.has('at-chess'), false, name); assert.equal(view.state.place, place); t.mock.restoreAll();
  }
});

test('nobody is at large while the chess set is opening, open or closing, and then they are again', async t => {
  for (const motion of [true, false]) {
    const it = able(t, {motion}), {view, tick, press} = it, seen = new Set<string>(); assert.equal(view.atLarge, true);
    const check = () => { const stage: Stage | null = view.chessStage; assert.equal(view.atLarge, stage === null, String(stage)); if (stage) seen.add(stage); };
    // A look down at what was just set down is given up, not kept for afterwards.
    let turned = 0; view.turning = () => { turned++; return [0, .1]; }; view.step(); assert.equal(turned, 1); await press(); check(); view.turning = () => { turned++; return [0, .1]; };
    await tick(ARRIVAL + 600, check); assert.equal(turned, 1); assert.equal(view.turning, null); assert.equal(view.chessStage, 'inside'); view.foldChess(); check(); await tick(LEAVING + 600, check);
    assert.deepEqual([...seen], ['preparing', 'arriving', 'inside', 'leaving']); assert.equal(view.chessStage, null); assert.equal(view.atLarge, true); t.mock.restoreAll();
  }
});

test('the keys that walk do nothing from the press that opens the box until the visitor is back on their feet', t => {
  // A view as its constructor makes it: what holds the keys back is decided there.
  const target = new EventTarget(), location = {search: ''}, storage = browser();
  for (const [name, value] of Object.entries({window: target, document: {addEventListener() {}, querySelectorAll: () => []}, addEventListener() {}, matchMedia: () => target, innerWidth: 800, innerHeight: 600, location, localStorage: storage})) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name); t.after(() => before ? Object.defineProperty(globalThis, name, before) : Reflect.deleteProperty(globalThis, name)); Object.defineProperty(globalThis, name, {configurable: true, value});
  }
  const view = new SpaceView({getContext: () => null}); t.after(() => view.keys.dispose());
  const press = () => { target.dispatchEvent(Object.assign(new Event('keydown', {cancelable: true}), {code: 'KeyW'})); const walks = view.keys.moving(); view.keys.release(); return walks; };
  assert.equal(press(), true); view.openingChess = Promise.resolve(); assert.equal(view.chessStage, 'preparing'); assert.equal(press(), false, 'while it is fetched'); view.openingChess = null;
  for (const stage of ['arriving', 'inside', 'leaving']) { Object.assign(view, {chess: {stage}}); assert.equal(press(), false, stage); }
  view.chess = null; assert.equal(press(), true);
});

test('the sea goes on between the frames of the view, but not while the view is paused or has lost the world', async t => {
  const it = aboard(t); await it.inside();
  const over = (moment: typeof it.moment) => { Object.assign(it.moment, {stale: false, paused: false}, moment, {motionSeconds: 50}); it.frame(); const from = it.drawn.length; for (let i = 0; i < 4; i++) { clock += 8; it.view.chess.refresh(); } return it.drawn.slice(from).map(({seconds = 0}) => Math.round((seconds - 50) * 1000)); };
  const going = over({}); assert.equal(going.length, 4); assert.deepEqual(going, [8, 16, 24, 32]);
  assert.deepEqual(over({paused: true}), [0, 0, 0, 0]); assert.deepEqual(over({stale: true}), [0, 0, 0, 0]);
});
