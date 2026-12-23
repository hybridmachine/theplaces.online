import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import { COLS, PIECE, cutEdges, isComplete, pack, straighten, tipOut } from '../shared/jigsaw.js';
import { FRAME_CENTRE, PUZZLES } from '../shared/lakeside-puzzles.js';
import { LAKESIDE_INTERIOR as I } from '../shared/lakeside-interior.js';
import { LAKESIDE_SPACE } from '../shared/lakeside-space.js';
import { LAKESIDE_DRESSING } from '../shared/lakeside-dressing.js';
import { validInterior } from '../shared/interior.js';
import { KINDS } from '../shared/furniture.js';
import { viewOpenings } from '../shared/window-views.js';
import { buildInterior } from '../public/space/interior/index.js';
import { RECIPES } from '../public/space/interior/furniture.js';
import { createDesk } from '../public/space/jigsaw/desk.js';
import { JIGSAW_KEY } from '../public/space/jigsaw/memory.js';
import { makeSprites } from '../public/space/jigsaw/table-draw.js';
import { toScreen } from '../public/space/jigsaw/table-view.js';
import { page, picture, store } from './jigsaw-page.js';

const IDS = PUZZLES.map(p => p.id), SMALL = {width: 836, height: 470}, openings = viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING);
const room = () => { page(); const inside = buildInterior(THREE, {interior: I, art: {surfaces: {hills: new THREE.Texture()}}, openings}); inside.buildRest(0); return inside; };
const group = inside => inside.scene.getObjectByName('puzzles');
const meshes = inside => { const out = []; group(inside)?.traverse(o => { if (o.isMesh && o.visible) out.push(o); }); return out; };
// Every drawn vertex as [a, d, z].
const points = inside => meshes(inside).flatMap(({geometry: g}) => { const p = g.getAttribute('position'); return Array.from({length: p.count}, (_, i) => [p.getX(i), -p.getZ(i), p.getY(i)]); });
const framed = inside => PUZZLES.filter(({wall: [lo, hi]}) => points(inside).some(([a, , z]) => z > 1.2 && a >= lo - 1e-6 && a <= hi + 1e-6)).map(p => p.id);

test('three wide frames can hang on the study wall beside everything already there', () => {
  assert.equal(KINDS['picture-wide'].height, .55); assert.equal(KINDS['picture-wide'].standing, 'wall-hung'); assert.equal(RECIPES['picture-wide'], undefined);
  const hung = PUZZLES.map(({id, wall}) => ({id: `frame-${id}`, kind: 'picture-wide', room: 'study', wall: 'd', line: 0, along: [...wall], z: FRAME_CENTRE}));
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
  const all = points(inside), span = i => [Math.min(...all.map(p => p[i])), Math.max(...all.map(p => p[i]))];
  for (const [got, want] of [[span(0), [13.18, 14.38]], [span(1), [.12, .78]]]) got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < .001, `${got}`));
  // Its far left corner, u 0 and the top of the sheet, lies at the window and the sitter's left.
  const {geometry: g} = meshes(inside)[0], p = g.getAttribute('position'), uv = g.getAttribute('uv');
  const corner = Array.from({length: p.count}, (_, i) => i).find(i => uv.getX(i) < 1e-6 && uv.getY(i) > 1 - 1e-6);
  assert.ok(Math.abs(p.getX(corner) - 14.38) < .001 && Math.abs(-p.getZ(corner) - .12) < .001);
  desk.setTable(null, null); assert.equal(meshes(inside).length, 0);
  desk.dispose();
});

test('the desk is seen when the study is, and outlives the lit materials', () => {
  const inside = room(), desk = createDesk(inside, {puzzles: PUZZLES});
  desk.setBoxes({cottage: 'closed'}); desk.setSmall('cottage', SMALL); desk.setFrames(['cottage']);
  const study = () => inside.shownRooms.includes('study');
  for (const from of ['study', 'kitchen', 'hall', 'master', null]) { inside.showFrom(from); assert.equal(group(inside).visible, study(), `from ${from}`); }
  const before = meshes(inside).map(m => m.material), maps = before.map(m => m.map); assert.equal(inside.lit, true);
  const warn = console.warn; console.warn = () => {}; inside.fallBack(); console.warn = warn;
  assert.equal(inside.lit, false);
  meshes(inside).forEach((m, i) => { assert.equal(m.material.isMeshLambertMaterial, true, m.name); assert.ok(!before.includes(m.material)); if (m.name === 'puzzle-pictures') { assert.equal(m.material.map, maps[i]); assert.equal(m.material.alphaTest, .5); } });
  desk.setFrames([]); desk.setFrames(['cottage']); assert.deepEqual(framed(inside), ['cottage'], 'and can still change');
  desk.dispose();
});

test('disposing frees the texture and the geometry, and twice does no harm', () => {
  const inside = room(), desk = createDesk(inside, {puzzles: PUZZLES}), freed = [];
  desk.setBoxes({cottage: 'closed'}); desk.setSmall('cottage', SMALL); desk.setFrames(['cottage']);
  const drawn = meshes(inside), texture = drawn.find(m => m.name === 'puzzle-pictures').material.map;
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
const kept = (state, done = null, rev = 1) => ({[`${JIGSAW_KEY}:first`]: JSON.stringify(pack('first', state, {rev, view: null, done})), [JIGSAW_KEY]: JSON.stringify({version: 1, open: 'first'})});
async function finishing(t, {state = nearly(), done = null, storage = store(kept(state, done)), ...options} = {}) {
  let now = 1000; t.mock.method(performance, 'now', () => now);
  const it = page({storage, ...options});
  await it.table.begin();
  const tick = ms => { for (const end = now + ms; now < end;) { now = Math.min(end, now + 20); it.table.render(); } };
  const place = () => { const [x, y] = it.at(199), [u, v] = toScreen(it.table.view, it.root.size, HOME); it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', u, v); it.canvas.fire('pointerup', u, v); };
  const offered = () => it.all(n => n.tag === 'button' && n.reachable).map(n => n.textContent || n.attributes['aria-label']);
  tick(20);
  return {...it, tick, place, offered};
}
const HANG = 'Hang it on the wall';

test('the last join is kept as finished at once, before anything moves', async t => {
  const it = await finishing(t, {reducedMotion: false}); it.place();
  assert.equal(isComplete(it.table.state), true); assert.ok(it.record('first').done > 0); assert.equal(isComplete(it.record('first').state), true);
  assert.deepEqual(it.offered(), ['Step back']); assert.deepEqual(it.cues.slice(-1), ['join']);
});
test('then the picture straightens, waits, and only one thing is offered beside Step back', async t => {
  for (const reducedMotion of [false, true]) {
    const it = await finishing(t, {reducedMotion}); it.place(); it.tick(200);
    assert.deepEqual(it.table.state, straighten(it.table.state)); assert.equal(it.cues.filter(c => c === 'finish').length, 1); assert.deepEqual(it.record('first').state, it.table.state);
    it.tick(1000); assert.deepEqual(it.offered(), ['Step back'], 'not at once'); it.tick(1300); assert.deepEqual(it.offered(), ['Step back', HANG]);
    it.table.lookAtLid(); it.table.showBoxes(); it.root.size = {width: 1300, height: 800}; it.table.resize(); it.tick(40);
    assert.deepEqual(it.offered(), ['Step back', HANG]); assert.equal(it.table.puzzle.id, 'first'); assert.equal(it.table.back(), false, 'Escape has only getting up left');
    const [x, y] = it.at(100), before = it.table.state; it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 60, y); it.canvas.fire('pointerup', x + 60, y); assert.deepEqual(it.table.state, before);
    t.mock.restoreAll();
  }
});
test('focus goes to the button that hangs it from any control that is put away, and is left alone on one that stays', async t => {
  for (const [label, last] of [['Whole table', HANG], ['Look at the lid', HANG], ['Step back', 'Step back']]) {
    const it = await finishing(t); it.button(label).focus(); it.place(); it.tick(2600);
    assert.equal(it.document.activeElement.textContent, last, label); t.mock.restoreAll();
  }
});
test('hanging it and stepping back both clear the desk, and neither forgets the day it was first finished', async t => {
  for (const label of [HANG, 'Step back']) {
    const hung = [], it = await finishing(t, {done: 77, onHang: id => hung.push(id)}); it.place(); it.tick(2600);
    it.button(label).click(); assert.equal(hung.length + it.left.length, 1); assert.equal(it.table.whole, 'first');
    it.table.withdraw(); assert.equal(it.memory.open, null); it.table.close();
    assert.equal(it.record('first').done, 77); assert.deepEqual(it.memory.finished(), ['first']); assert.equal(it.table.whole, null);
    t.mock.restoreAll();
  }
});
test('a page closed before the picture was hung finds a clear table and the boxes', async t => {
  const it = await finishing(t, {state: whole(), done: 5});
  assert.equal(it.table.puzzle, null); assert.equal(it.memory.open, null); assert.equal(it.table.boxes.shown, true); assert.deepEqual(it.memory.finished(), ['first']);
});
test('one finished and tipped out again is an ordinary puzzle, and finishing it leads to the same place', async t => {
  const it = await finishing(t, {done: 5}); assert.equal(it.table.puzzle.id, 'first'); assert.equal(it.table.whole, null);
  assert.ok(it.offered().includes('Look at the lid')); it.place(); it.tick(2600); assert.deepEqual(it.offered(), ['Step back', HANG]); assert.equal(it.record('first').done, 5);
});
test('one finished in another tab is finished here too, even from under a lid', async t => {
  const it = await finishing(t, {reducedMotion: false});
  it.storage.setItem(`${JIGSAW_KEY}:first`, JSON.stringify(pack('first', whole(), {rev: 9, view: null, done: 42})));
  it.table.lookAtLid(); assert.equal(it.table.boxes.raised, 'first'); it.table.boxes.back(); it.button('Zoom in').click(); it.tick(400); it.table.lookAtLid();
  it.document.hidden = true; it.document.dispatchEvent(new Event('visibilitychange')); it.document.hidden = false;
  assert.equal(it.table.whole, 'first'); assert.equal(it.table.boxes.raised, null); it.tick(2600); assert.deepEqual(it.offered(), ['Step back', HANG]); assert.equal(it.record('first').done, 42);
});
test('it is finished for this visit even where nothing can be stored', async t => {
  const storage = store(kept(nearly())); const it = await finishing(t, {storage}); storage.setItem = () => { throw new Error('full'); };
  it.place(); it.tick(2600); assert.deepEqual(it.offered(), ['Step back', HANG]); it.table.withdraw(); it.table.close(); assert.deepEqual(it.memory.finished(), ['first']); assert.equal(it.memory.open, null);
});
