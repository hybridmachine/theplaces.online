import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import { COLS, PIECE, cutEdges, isComplete, pack, straighten, tipOut } from '../shared/jigsaw.ts';
import { FRAME_CENTRE, PUZZLES } from '../shared/lakeside-puzzles.ts';
import { LAKESIDE_INTERIOR as I } from '../shared/lakeside-interior.ts';
import { LAKESIDE_SPACE } from '../shared/lakeside-space.ts';
import { LAKESIDE_DRESSING } from '../shared/lakeside-dressing.ts';
import { validInterior } from '../shared/interior.ts';
import { KINDS } from '../shared/furniture.ts';
import { viewOpenings } from '../shared/window-views.ts';
import { buildInterior } from '../public/space/interior/index.ts';
import { RECIPES } from '../public/space/interior/furniture.ts';
import { StudyDesk, createDesk } from '../public/space/jigsaw/desk.ts';
import { JIGSAW_KEY, JigsawMemory } from '../public/space/jigsaw/memory.ts';
import { makeSprites } from '../public/space/jigsaw/table-draw.ts';
import { finishedView, fitScale, toScreen, wholeTable } from '../public/space/jigsaw/table-view.ts';
import { page, store } from './jigsaw-page.ts';

const IDS = PUZZLES.map(p => p.id), SMALL = {width: 836, height: 470}, openings = viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING);
const room = () => { page(); const inside = buildInterior(THREE, {interior: I, art: {surfaces: {hills: new THREE.Texture()}}, openings}); inside.buildRest(0); return inside; };
const group = (inside: ReturnType<typeof buildInterior>) => inside.scene.getObjectByName('puzzles');
const meshes = (inside: ReturnType<typeof buildInterior>) => { const out: ReturnType<typeof meshOf>[] = []; group(inside)?.traverse(o => { if (o instanceof THREE.Mesh && o.visible) out.push(meshOf(o)); }); return out; };
// Every drawn vertex as [a, d, z].
const points = (inside: ReturnType<typeof buildInterior>) => meshes(inside).flatMap(({geometry: g}) => { const p = g.getAttribute('position'); return Array.from({length: p.count}, (_, i) => [p.getX(i), -p.getZ(i), p.getY(i)]); });
const framed = (inside: ReturnType<typeof buildInterior>) => PUZZLES.filter(({wall: [lo, hi]}) => points(inside).some(([a, , z]) => z > 1.2 && a >= lo - 1e-6 && a <= hi + 1e-6)).map(p => p.id);

test('three wide frames can hang on the study wall beside everything already there', () => {
  assert.equal(KINDS['picture-wide'].height, .55); assert.equal(KINDS['picture-wide'].standing, 'wall-hung'); assert.equal(RECIPES['picture-wide'], undefined);
  const hung = PUZZLES.map(({id, wall}) => ({id: `frame-${id}`, kind: 'picture-wide', room: 'study', wall: 'd' as const, line: 0, along: [...wall], z: FRAME_CENTRE}));
  assert.equal(FRAME_CENTRE, 1.55); assert.equal(validInterior({...I, furniture: [...I.furniture, ...hung]}), true);
});

test('the desk adds at most four meshes, whatever is on it and on the wall', () => {
  const inside = room(), desk = createDesk(inside, {puzzles: PUZZLES});
  assert.equal(meshes(inside).length, 0, 'nothing until it is told of something');
  desk.setBoxes(Object.fromEntries(IDS.map(id => [id, 'closed']))); assert.ok(meshes(inside).length >= 1, 'boxes on plain card, without their pictures');
  for (const id of IDS) desk.setSmall(id, SMALL);
  desk.setFrames(IDS); desk.setTable(makeSprites(SMALL, cutEdges(1041)), tipOut(4));
  assert.ok(meshes(inside).length <= 4, `${meshes(inside).length} meshes`);
  for (const [a, d, z] of points(inside)) assert.ok(a > 12.88 && a < 17.7 && d >= I.wall / 2 - 1e-6 && d < .81 && z >= .75 - 1e-6 && z < 1.9, `${a},${d},${z}`);
  for (const m of meshes(inside)) for (const name of ['light', 'spill']) assert.ok(m.geometry.getAttribute(name), `${m.name} takes the room's light`);
  desk.dispose();
});

test('only finished puzzles have a frame, an empty wall has nothing, and a frame waits for its picture', () => {
  const inside = room(), desk = createDesk(inside, {puzzles: PUZZLES});
  desk.setBoxes({cottage: 'finished'}); assert.deepEqual(framed(inside), []);
  desk.setFrames(['cottage']); assert.deepEqual(framed(inside), [], 'its picture has not come');
  desk.setSmall('cottage', SMALL); assert.deepEqual(framed(inside), ['cottage']);
  desk.setSmall('lanterns', SMALL); assert.deepEqual(framed(inside), ['cottage'], 'a picture alone hangs nothing');
  desk.setFrames(['cottage', 'lanterns']); assert.deepEqual(framed(inside), ['cottage', 'lanterns']);
  desk.setFrames([]); assert.deepEqual(framed(inside), []);
  desk.dispose();
});

test('the boxes stand at the end away from the lamp, clear of the working area', () => {
  const inside = room(), desk = createDesk(inside, {puzzles: PUZZLES});
  for (const states of [['closed', 'closed', 'closed'], ['started', 'finished', 'closed']]) {
    desk.setBoxes(Object.fromEntries(IDS.map((id, i) => [id, states[i]])));
    const as = points(inside).map(p => p[0]); assert.ok(Math.min(...as) > 12.88 && Math.max(...as) < 13.18, `${Math.min(...as)} to ${Math.max(...as)}`);
  }
  desk.dispose();
});

test('the puzzle lies on the desk just where the flat table shows it, and is taken away again', () => {
  const inside = room(), desk = createDesk(inside, {puzzles: PUZZLES}), sprites = makeSprites(SMALL, cutEdges(1041));
  desk.setTable(sprites, tipOut(4));
  const all = points(inside), span = (i: number) => [Math.min(...all.map(p => p[i])), Math.max(...all.map(p => p[i]))];
  for (const [got, want] of [[span(0), [13.18, 14.38]], [span(1), [.12, .78]]]) got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < .001, `${got}`));
  // Its far left corner, u 0 and the top of the sheet, lies at the window and the sitter's left.
  const {geometry: g} = meshes(inside)[0], p = g.getAttribute('position'), uv = g.getAttribute('uv');
  const corner = required(Array.from({length: p.count}, (_, i) => i).find(i => uv.getX(i) < 1e-6 && uv.getY(i) > 1 - 1e-6), 'corner');
  assert.ok(Math.abs(p.getX(corner) - 14.38) < .001 && Math.abs(-p.getZ(corner) - .12) < .001);
  desk.setTable(null, null); assert.equal(meshes(inside).length, 0);
  desk.dispose();
});

test('the desk is seen when the study is, and outlives the lit materials', () => {
  const inside = room(), desk = createDesk(inside, {puzzles: PUZZLES});
  desk.setBoxes({cottage: 'closed'}); desk.setSmall('cottage', SMALL); desk.setFrames(['cottage']);
  const study = () => inside.shownRooms.includes('study');
  for (const from of ['study', 'kitchen', 'hall', 'master', null]) { inside.showFrom(from); assert.equal(required(group(inside), 'group result').visible, study(), `from ${from}`); }
  const before = meshes(inside).map(m => m.material), maps = before.map(m => m.map); assert.equal(inside.lit, true);
  const warn = console.warn; console.warn = () => {}; inside.fallBack(); console.warn = warn;
  assert.equal(inside.lit, false);
  meshes(inside).forEach((m, i) => { assert.equal(m.material.isMeshLambertMaterial, true, m.name); assert.ok(!before.includes(m.material)); if (m.name === 'puzzle-pictures') { assert.equal(m.material.map, maps[i]); assert.equal(m.material.alphaTest, .5); } });
  desk.setFrames([]); desk.setFrames(['cottage']); assert.deepEqual(framed(inside), ['cottage'], 'and can still change');
  desk.dispose();
});

test('disposing frees the texture and the geometry, and twice does no harm', () => {
  const inside = room(), desk = createDesk(inside, {puzzles: PUZZLES}), freed: object[] = [];
  desk.setBoxes({cottage: 'closed'}); desk.setSmall('cottage', SMALL); desk.setFrames(['cottage']);
  const drawn = meshes(inside), texture = required(drawn.find(m => m.name === 'puzzle-pictures')?.material.map, 'picture texture');
  for (const thing of [texture, ...drawn.map(m => m.geometry)]) thing.addEventListener('dispose', () => freed.push(thing));
  desk.dispose(); desk.dispose();
  assert.equal(new Set(freed).size, drawn.length + 1); assert.equal(group(inside), undefined); assert.equal(texture.image.width, 0, 'the canvas too');
  desk.setBoxes({cottage: 'closed'}); desk.setFrames(['cottage']); assert.equal(group(inside), undefined, 'and a late change builds nothing');
  inside.dispose();
});

// ——— The last piece ———

// Everything joined and turned, a little off the middle, but for the last piece, which lies loose at the side.
const HOME = [31500 + 19 * PIECE[0], 17800 + 9 * PIECE[1]], LOOSE = [105000, 58000];
const whole = () => ({order: Array.from({length: 200}, (_, i) => i), pieces: Array.from({length: 200}, (_, i) => ({x: 31500 + i % COLS * PIECE[0], y: 17800 + Math.floor(i / COLS) * PIECE[1], turn: 0, group: 0}))});
const nearly = () => { const s = whole(); s.pieces[199] = {x: LOOSE[0], y: LOOSE[1], turn: 0, group: 199}; return s; };
const kept = (state: ReturnType<typeof import('../shared/jigsaw.ts').tipOut>, done: number | null = null, rev: number = 1) => ({[`${JIGSAW_KEY}:first`]: JSON.stringify(pack('first', state, {rev, view: null, done})), [JIGSAW_KEY]: JSON.stringify({version: 1, open: 'first'})});
async function finishing(t: import('node:test').TestContext, {state = nearly(), done = null, storage = store(kept(state, done)), ...options}: import('./jigsaw-page.ts').PageOptions & {state?: ReturnType<typeof nearly>; done?: number | null} = {}) {
  let now = 1000; t.mock.method(performance, 'now', () => now);
  const it = page({storage, ...options});
  await it.table.begin();
  const tick = (ms: number) => { for (const end = now + ms; now < end;) { now = Math.min(end, now + 20); it.table.render(); } };
  const place = () => { const [x, y] = it.at(199), [u, v] = toScreen(required(it.table.view, 'it.table.view'), required(it.root.size, 'it.root.size'), HOME); it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', u, v); it.canvas.fire('pointerup', u, v); };
  const offered = () => it.all(n => n.tag === 'button' && n.reachable).map(n => n.textContent || n.attributes['aria-label']);
  tick(20);
  return {...it, tick, place, offered};
}
const HANG = 'Hang it on the wall';

test('the last join is kept as finished at once, before anything moves', async t => {
  const it = await finishing(t, {reducedMotion: false}); it.place();
  assert.equal(isComplete(required(it.table.state, 'it.table.state')), true); assert.ok(required(it.record('first')?.done, 'completion time') > 0); assert.equal(isComplete(required(it.record('first'), 'record result').state), true);
  assert.deepEqual(it.offered(), ['Step back']); assert.deepEqual(it.cues.slice(-1), ['join']);
});
test('then the picture straightens, waits, and only one thing is offered beside Step back', async t => {
  for (const reducedMotion of [false, true]) {
    const it = await finishing(t, {reducedMotion}); it.place(); it.tick(200);
    assert.deepEqual(it.table.state, straighten(required(it.table.state, 'it.table.state'))); assert.equal(it.cues.filter(c => c === 'finish').length, 1); assert.deepEqual(required(it.record('first'), 'record result').state, it.table.state);
    it.tick(1000); assert.deepEqual(it.offered(), ['Step back'], 'not at once'); it.tick(1300); assert.deepEqual(it.offered(), ['Step back', HANG]);
    it.table.lookAtLid(); it.table.showBoxes(); it.root.size = {width: 1300, height: 800}; it.table.resize(); it.tick(40);
    assert.deepEqual(it.offered(), ['Step back', HANG]); assert.equal(required(it.table.puzzle, 'it.table.puzzle').id, 'first'); assert.equal(it.table.back(), false, 'Escape has only getting up left');
    const [x, y] = it.at(100), before = it.table.state; it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 60, y); it.canvas.fire('pointerup', x + 60, y); assert.deepEqual(it.table.state, before);
    t.mock.restoreAll();
  }
});
test('focus goes to the button that hangs it from any control that is put away, and is left alone on one that stays', async t => {
  for (const [label, last] of [['Whole table', HANG], ['Look at the lid', HANG], ['Step back', 'Step back']]) {
    const it = await finishing(t); it.button(label).focus(); it.place(); it.tick(2600);
    assert.equal(required(it.document.activeElement, 'it.document.activeElement').textContent, last, label); t.mock.restoreAll();
  }
});
test('hanging it and stepping back both clear the desk, and neither forgets the day it was first finished', async t => {
  for (const label of [HANG, 'Step back']) {
    const hung = [], it = await finishing(t, {done: 77, onHang: id => hung.push(id)}); it.place(); it.tick(2600);
    it.button(label).click(); assert.equal(hung.length + it.left.length, 1); assert.equal(it.table.whole, 'first');
    it.table.withdraw(); assert.equal(it.memory.open, null); it.table.close();
    assert.equal(required(it.record('first'), 'record result').done, 77); assert.deepEqual(it.memory.finished(), ['first']); assert.equal(it.table.whole, null);
    t.mock.restoreAll();
  }
});
test('a page closed before the picture was hung finds a clear table and the boxes', async t => {
  const it = await finishing(t, {state: whole(), done: 5});
  assert.equal(it.table.puzzle, null); assert.equal(it.memory.open, null); assert.equal(it.table.boxes.shown, true); assert.deepEqual(it.memory.finished(), ['first']);
});
test('one finished and tipped out again is an ordinary puzzle, and finishing it leads to the same place', async t => {
  const it = await finishing(t, {done: 5}); assert.equal(required(it.table.puzzle, 'it.table.puzzle').id, 'first'); assert.equal(it.table.whole, null);
  assert.ok(it.offered().includes('Look at the lid')); it.place(); it.tick(2600); assert.deepEqual(it.offered(), ['Step back', HANG]); assert.equal(required(it.record('first'), 'record result').done, 5);
});
test('one finished in another tab is finished here too, even from under a lid', async t => {
  const it = await finishing(t, {reducedMotion: false});
  required(it.storage, 'it.storage').setItem(`${JIGSAW_KEY}:first`, JSON.stringify(pack('first', whole(), {rev: 9, view: null, done: 42})));
  it.table.lookAtLid(); assert.equal(it.table.boxes.raised, 'first'); it.table.boxes.back(); it.button('Zoom in').click(); it.tick(400); it.table.lookAtLid();
  it.document.hidden = true; it.document.dispatchEvent(new Event('visibilitychange')); it.document.hidden = false;
  assert.equal(it.table.whole, 'first'); assert.equal(it.table.boxes.raised, null); it.tick(2600); assert.deepEqual(it.offered(), ['Step back', HANG]); assert.equal(required(it.record('first'), 'record result').done, 42);
});
test('it is finished for this visit even where nothing can be stored', async t => {
  const storage = store(kept(nearly())); const it = await finishing(t, {storage}); storage.setItem = () => { throw new Error('full'); };
  it.place(); it.tick(2600); assert.deepEqual(it.offered(), ['Step back', HANG]); it.table.withdraw(); it.table.close(); assert.deepEqual(it.memory.finished(), ['first']); assert.equal(it.memory.open, null);
});
// Another window on the same storage: tips the box out again, and leaves it on its table.
const restart = (it: Awaited<ReturnType<typeof finishing>>) => { const other = new JigsawMemory({storage: it.storage, ids: ['first', 'second']}), {done} = required(other.load('first'), 'first'); assert.equal(other.save('first', {state: tipOut(3), view: null, done}), 'saved'); other.open = 'first'; return required(other.load('first'), 'load result').state; };
const LOOSE_AGAIN = ['Step back', 'Choose another box', 'Look at the lid'];
const loose = (it: Awaited<ReturnType<typeof finishing>>, state: ReturnType<typeof import('../shared/jigsaw.ts').tipOut>) => {
  assert.equal(it.table.whole, null); assert.deepEqual(it.table.state, state); assert.equal(it.memory.open, 'first', 'still the one left out');
  for (const label of LOOSE_AGAIN) assert.ok(it.offered().includes(label), label); assert.ok(!it.offered().includes(HANG));
};
test('one started again in another window is loose here too, whether it was zoomed, untouched or has just been finished', async t => {
  for (const reducedMotion of [false, true]) for (const zoom of [false, true]) {
    const it = await finishing(t, {reducedMotion}); it.place(); if (zoom) it.canvas.fire('wheel', 700, 400, {deltaY: -60}); it.tick(2600); assert.ok(it.offered().includes(HANG)); it.button(HANG).focus();
    const state = restart(it); it.table.putDown(); loose(it, state); assert.equal(required(it.table.onTable, 'it.table.onTable').whole, false); assert.equal(it.document.activeElement, it.canvas, 'focus is not left on a button that has gone');
    const index = it.clear(), [x, y] = it.at(index), {x: before} = required(it.table.state, 'it.table.state').pieces[index]; it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 40, y); it.canvas.fire('pointerup', x + 40, y);
    assert.notEqual(required(it.table.state, 'it.table.state').pieces[index].x, before, 'and can be moved'); t.mock.restoreAll();
  }
});
test('one started again elsewhere as the last piece lands stays loose, with no word of a finish', async t => {
  const it = await finishing(t, {reducedMotion: false}); it.place(); const state = restart(it); it.tick(3000); loose(it, state); assert.ok(!it.cues.includes('finish'));
});
test('one started again elsewhere is loose after its finished tab has been hidden', async t => {
  const it = await finishing(t); it.place(); it.tick(2600); const state = restart(it); it.document.hidden = true; it.document.dispatchEvent(new Event('visibilitychange')); it.document.hidden = false; loose(it, state);
});
test('one started again elsewhere is loose here too when its last piece joins while it is still in the hand', async t => {
  for (const reducedMotion of [false, true]) {
    const state = nearly(); state.pieces[199].turn = 3; const it = await finishing(t, {state, reducedMotion}), [x, y] = it.at(199), [u, v] = toScreen(required(it.table.view, 'it.table.view'), required(it.root.size, 'it.root.size'), HOME);
    it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', u, v); const other = restart(it); it.canvas.fire('pointermove', u, v, {button: 2, buttons: 3}); it.tick(60);
    loose(it, other); assert.ok(!it.offered().includes(HANG)); it.canvas.fire('pointermove', u + 90, v + 60); it.canvas.fire('pointerup', u + 90, v + 60); it.tick(3000);
    loose(it, other); assert.ok(!it.cues.includes('finish')); t.mock.restoreAll();
  }
});
test('a finished picture taken from another tab lies straight, as this one had been put', async t => {
  const it = await finishing(t); it.place(); it.tick(2600); assert.deepEqual(it.table.state, straighten(required(it.table.state, 'it.table.state')));
  required(it.storage, 'it.storage').setItem(`${JIGSAW_KEY}:first`, JSON.stringify(pack('first', whole(), {rev: 30, view: null, done: 42}))); assert.notDeepEqual(whole(), straighten(whole()));
  it.table.putDown(); it.tick(40); assert.deepEqual(it.table.state, straighten(whole())); assert.equal(it.table.whole, 'first'); assert.ok(it.offered().includes(HANG));
});
test('hanging one picture leaves alone a different box that another window has out', async t => {
  const it = await finishing(t); it.place(); it.tick(2600); new JigsawMemory({storage: it.storage, ids: ['first', 'second']}).open = 'second'; it.table.putDown(); assert.equal(it.table.whole, 'first'); assert.equal(it.memory.open, 'second');
});

test('a last piece joined by turning it in the hand is put down there and then', async t => {
  for (const reducedMotion of [false, true]) {
    const state = nearly(); state.pieces[199].turn = 3; const it = await finishing(t, {state, reducedMotion});
    const [x, y] = it.at(199), [u, v] = toScreen(required(it.table.view, 'it.table.view'), required(it.root.size, 'it.root.size'), HOME); it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', u, v);
    assert.equal(it.table.whole, null); it.canvas.fire('pointermove', u, v, {button: 2, buttons: 3}); assert.equal(it.table.whole, 'first');
    it.canvas.fire('pointermove', u + 150, v - 80); it.tick(500); it.canvas.fire('pointermove', u + 90, v + 60); it.tick(2600); it.canvas.fire('pointerup', u + 90, v + 60); it.tick(100);
    assert.deepEqual(it.table.state, straighten(required(it.table.state, 'it.table.state')), 'in the middle of the table'); assert.deepEqual(required(it.record('first'), 'record result').state, it.table.state); assert.deepEqual(it.offered(), ['Step back', HANG]);
    assert.deepEqual(it.cues.slice(-2), ['join', 'finish'], 'with one sound for the join'); t.mock.restoreAll();
  }
});
test('and so is one turned by the Turn button after a touch', async t => {
  const state = nearly(); state.pieces[199] = {x: HOME[0] + 60, y: HOME[1] + 60, turn: 3, group: 199}; const it = await finishing(t, {state}), [x, y] = it.at(199), touch = {pointerType: 'touch'};
  it.canvas.fire('pointerdown', x, y, touch); it.canvas.fire('pointerup', x, y, touch); it.tick(40); it.button('Turn').click(); assert.equal(it.table.whole, 'first'); it.tick(2600); assert.deepEqual(it.table.state, straighten(required(it.table.state, 'it.table.state'))); assert.deepEqual(it.offered(), ['Step back', HANG]);
});

const SCREENS = [[1920, 1080], [1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [320, 568], [844, 390], [667, 375], [568, 320]].map(([width, height]) => ({width, height}));
test('the finished picture is brought near, whole and clear of every button, at every size', () => {
  for (const screen of SCREENS) {
    const view = finishedView(screen), name = `${screen.width} × ${screen.height}`, [[x0, y0], [x1, y1]] = [[-30000, -16875], [30000, 16875]].map(([x, y]) => toScreen(view, screen, [60000 + x, wholeTable(screen).y + y]));
    assert.ok(x0 >= 23 && x1 <= screen.width - 23, `${name}: a margin at each side`); assert.ok(y0 >= 66 + 8 && y1 <= screen.height - 66 - 8, `${name}: clear above and below: ${y0}, ${screen.height - y1}`);
    assert.ok(view.scale >= fitScale(screen), name); if (screen.width < 500) assert.ok(x1 - x0 > screen.width * .8, `${name}: most of a phone's width`);
  }
});
test('that is where the ease ends, and a screen that changes shape keeps it so', async t => {
  for (const reducedMotion of [false, true]) {
    const it = await finishing(t, {reducedMotion, size: {width: 390, height: 844}}); it.table.lookAtLid(); it.button('Whole table').click(); it.tick(400); it.place(); it.tick(2600);
    assert.deepEqual(it.table.view, finishedView(required(it.root.size, 'size'))); it.root.size = {width: 844, height: 390}; it.table.resize(); it.tick(40); assert.deepEqual(it.table.view, finishedView(required(it.root.size, 'size'))); t.mock.restoreAll();
  }
});

test('one finished before and started again lies on the desk when the room is built, and keeps its frame', async () => {
  const inside = room(), state = tipOut(4), storage = store({[`${JIGSAW_KEY}:cottage`]: JSON.stringify(pack('cottage', state, {rev: 3, view: null, done: 5})), [JIGSAW_KEY]: JSON.stringify({version: 1, open: 'cottage'})});
  const desk = new StudyDesk(inside, {puzzles: PUZZLES, memory: new JigsawMemory({storage, ids: IDS}), loadImage: async () => SMALL, idle: async () => {}}); await desk.lay();
  assert.ok(points(inside).some(([a, , z]) => a > 13.3 && z < 1), 'its pieces are there'); assert.deepEqual(framed(inside), ['cottage']); desk.dispose(); inside.dispose();
});
test('a picture whose every piece is joined but that nobody has been told is finished is still on the desk, and has no frame', async () => {
  const inside = room(), storage = store({[`${JIGSAW_KEY}:cottage`]: JSON.stringify(pack('cottage', whole(), {rev: 3, view: null, done: null})), [JIGSAW_KEY]: JSON.stringify({version: 1, open: 'cottage'})});
  const desk = new StudyDesk(inside, {puzzles: PUZZLES, memory: new JigsawMemory({storage, ids: IDS}), loadImage: async () => SMALL, idle: async () => {}}); await desk.lay();
  assert.ok(points(inside).some(([a, , z]) => a > 13.3 && z < 1), 'its pieces are there'); assert.deepEqual(framed(inside), []); assert.equal(desk.shown.unfinished, 'The Lakeside Cottage'); desk.dispose(); inside.dispose();
});
test('a puzzle from a later version leaves its box in the room, and nothing of it on the desk, on the wall or in the description', async () => {
  const key = `${JIGSAW_KEY}:cottage`, text = JSON.stringify({...pack('cottage', whole(), {rev: 3, view: null, done: 5}), version: 2}), inside = room(), asked: string[] = [];
  const storage = store({[key]: text, [`${JIGSAW_KEY}:lanterns`]: JSON.stringify(pack('lanterns', tipOut(4), {rev: 1, view: null, done: 5})), [JIGSAW_KEY]: JSON.stringify({version: 1, open: 'cottage'})});
  const desk = new StudyDesk(inside, {puzzles: PUZZLES, memory: new JigsawMemory({storage, ids: IDS}), loadImage: async url => { asked.push(url); return SMALL; }, idle: async () => {}}); await desk.lay();
  assert.deepEqual(desk.shown, {boxes: 3, unfinished: null, hung: ['Lanterns on the Lake']}); assert.deepEqual(framed(inside), ['lanterns']); assert.ok(!points(inside).some(([a, , z]) => a > 13.3 && z < 1), 'nothing lies on the desk'); assert.ok(!asked.some(url => url.includes('cottage')));
  desk.show({id: null}); assert.equal(storage.getItem(key), text); assert.equal(storage.getItem(`${key}:unreadable`), null); assert.equal(storage.writes, 0); desk.dispose(); inside.dispose();
});
