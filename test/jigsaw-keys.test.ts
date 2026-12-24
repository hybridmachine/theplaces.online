import type {PuzzleState, PuzzleView, Piece} from '../shared/jigsaw.ts';
import {required} from '../shared/guards.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLS, COUNT, PIECE, TABLE, cutEdges, groupOf, isComplete, move, pack, putDown, tipOut, turn } from '../shared/jigsaw.ts';
import { JIGSAW_KEY, JigsawMemory } from '../public/space/jigsaw/memory.ts';
import { describePiece, nearestPiece } from '../public/space/jigsaw/index.ts';
import { drawTable, makeSprites } from '../public/space/jigsaw/table-draw.ts';
import { firstView, showing, toScreen, wholeTable } from '../public/space/jigsaw/table-view.ts';
import { LAPTOP, context, page, picture, store } from './jigsaw-page.ts';

const RIGHT = [1, 0], DOWN = [0, 1], LEFT = [-1, 0], UP = [0, -1], WAYS = [RIGHT, DOWN, LEFT, UP], PHONE = {width: 390, height: 844};
const random = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

// ——— Every piece can be reached ———

// Joined by the game's own rules: `tries` pieces, one after another, brought to a neighbour.
function partJoined(seed: number, tries: number) {
  let state = tipOut(seed); const next = random(seed);
  for (let n = 0; n < tries; n++) {
    const i = Math.floor(next() * COUNT), j = i % COLS < COLS - 1 && next() < .5 ? i + 1 : i + COLS < COUNT ? i + COLS : i - COLS;
    while (state.pieces[i].turn !== state.pieces[j].turn) state = turn(state, i, 1);
    let [x, y] = [(i % COLS - j % COLS) * PIECE[0], (Math.floor(i / COLS) - Math.floor(j / COLS)) * PIECE[1]];
    for (let q = 0; q < state.pieces[j].turn; q++) [x, y] = [-y, x];
    const [p, q] = [state.pieces[i], state.pieces[j]];
    state = putDown(move(state, i, q.x + x - p.x, q.y + y - p.y), i).state;
  }
  return state;
}
const laid = (seed: number, place: (index: number, piece: Piece) => {x:number; y:number}) => { const state = tipOut(seed); return {...state, pieces: state.pieces.map((p, i) => ({...p, ...place(i, p)}))}; };
const things = (state: ReturnType<typeof tipOut>) => new Set(state.pieces.map(p => p.group)).size;
// From everywhere at once: the least that any start reaches. `forward` never turns straight back, since that arrow goes back the way it came.
function least(state: ReturnType<typeof tipOut>, forward: boolean) {
  const to = state.pieces.map((_, i) => WAYS.map(way => nearestPiece(state, i, way))); let fewest = Infinity;
  for (let start = 0; start < COUNT; start++) {
    const seen = new Set([start * 5 + 4]), found = new Set([state.pieces[start].group]);
    for (const at of seen) for (let w = 0; w < 4; w++) {
      const next = to[Math.floor(at / 5)][w]; if (next < 0 || forward && at % 5 < 4 && w === (at % 5 + 2) % 4) continue;
      seen.add(next * 5 + (forward ? w : 4)); found.add(state.pieces[next].group);
    }
    fewest = Math.min(fewest, found.size);
  }
  return fewest;
}
// The three puzzles tip out by the same rule from any seed, so these stand for all of them.
const next = random(77), LAYOUTS: Record<string, PuzzleState> = {
  ...Object.fromEntries([1041, 2087, 3, 4, 5, 6].map(seed => [`tipped out from ${seed}`, tipOut(seed)])),
  ...Object.fromEntries([[1, 30], [2, 90], [3, 250], [4, 700], [5, 1500]].map(([seed, tries]) => [`joined ${tries} times`, partJoined(seed, tries)])),
  'in one pile': laid(9, () => ({x: 58000 + Math.floor(next() * 4000), y: 31000 + Math.floor(next() * 4000)})),
  'exactly together': laid(9, () => ({x: 60000, y: 33000})), 'exactly together in a corner': laid(9, () => ({x: 0, y: TABLE[1]})),
  'half of them piled': laid(9, (i, p) => i % 2 ? {x: 100000, y: 60000} : p),
  'along two edges': laid(9, i => i % 2 ? {x: Math.round(i * TABLE[0] / COUNT), y: 0} : {x: TABLE[0], y: Math.round(i * TABLE[1] / COUNT)}),
  'in rows': laid(9, i => ({x: 3000 + i % 20 * 6000, y: 3000 + Math.floor(i / 20) * 6000})),
};
test('the arrows reach every loose piece and group from any start', () => {
  for (const [name, state] of Object.entries(LAYOUTS)) { assert.equal(least(state, false), things(state), name); assert.equal(least(state, true), things(state), `${name}, without going back`); }
  assert.ok(things(LAYOUTS['joined 30 times']) > 160); assert.ok(things(LAYOUTS['joined 1500 times']) < 40);
});
test('an arrow goes the way it points, past the pieces of its own group, and stops where there is nothing', () => {
  for (const [name, state] of Object.entries(LAYOUTS)) for (let i = 0; i < COUNT; i += 3) WAYS.forEach(([wx, wy], w) => {
    const to = nearestPiece(state, i, WAYS[w]), {x, y} = state.pieces[i], past = (q: Piece) => (q.x - x) * wx + (q.y - y) * wy;
    if (to < 0) assert.ok(state.pieces.every(q => q.group === state.pieces[i].group || past(q) <= 2), name);
    else { assert.ok(past(state.pieces[to]) >= -2, name); assert.notEqual(state.pieces[to].group, state.pieces[i].group, name); }
  });
  const rows = LAYOUTS['in rows']; assert.deepEqual(WAYS.map(way => nearestPiece(rows, 45, way)), [46, 65, 44, 25]); assert.deepEqual([nearestPiece(rows, 0, LEFT), nearestPiece(rows, 0, UP)], [-1, -1]);
});

// ——— What is said ———

test('a piece is described by its kind, whether it is loose, and roughly where it lies', () => {
  const state = laid(3, () => ({x: 60000, y: 33000})), put = (i: number, x: number, y: number) => { state.pieces[i] = {x, y, turn: 0, group: i}; return describePiece(state, i); };
  assert.equal(put(5, 9000, 4000), 'Edge piece, loose, upper left.'); assert.equal(put(0, 60000, 65000), 'Corner piece, loose, lower middle.');
  assert.equal(put(25, 60000, 33000), 'Inner piece, loose, centre.'); assert.equal(put(39, 119000, 30000), 'Edge piece, loose, middle right.');
  const whole = LAYOUTS['joined 700 times'], group = whole.pieces.findIndex((p, i) => groupOf(whole, i).length > 3); assert.match(describePiece(whole, group), /^Joined pieces( with an edge| with a corner)?, [a-z ]+\.$/);
  for (const i of groupOf(whole, group)) assert.equal(describePiece(whole, i), describePiece(whole, group), 'a group is one thing');
});
test('nothing that is said gives a number, a count or where a piece belongs', () => {
  const words = /^(Corner piece, loose|Edge piece, loose|Inner piece, loose|Joined pieces|Joined pieces with an edge|Joined pieces with a corner), (upper left|upper middle|upper right|middle left|centre|middle right|lower left|lower middle|lower right)\.$/;
  for (const state of Object.values(LAYOUTS)) for (let i = 0; i < COUNT; i++) assert.match(describePiece(state, i), words);
  // Any other inner piece lying just there is described in the same words.
  const state = tipOut(3), said = new Set(); for (let i = 0; i < COUNT; i++) if (i > 20 && i < 179 && i % COLS && i % COLS < 19) said.add(describePiece({...state, pieces: state.pieces.map((p, n) => n === i ? {...p, x: 9000, y: 60000} : p)}, i));
  assert.deepEqual([...said], ['Inner piece, loose, lower left.']);
});

// ——— At the table ———

const saved = (state: ReturnType<typeof tipOut>, view: PuzzleView | null = null) => ({[`${JIGSAW_KEY}:first`]: JSON.stringify(pack('first', state, {rev: 1, view, done: null}))});
// A page with a puzzle on the table, its keys, a clock turned by hand, and all that has been said.
async function played(t: import('node:test').TestContext, {state = undefined, view = undefined, ...options}: import('./jigsaw-page.ts').PageOptions & {state?: PuzzleState; view?: PuzzleView} = {}) {
  t.mock.timers.enable({apis: ['setTimeout']}); let clock = 1000; t.mock.method(performance, 'now', () => clock);
  const it = page({...(state && {storage: store(saved(state, view))}), ...options}), {table, canvas} = it; await table.open('first'); table.render();
  const region = it.all(n => n.attributes.role === 'status'), heard: string[] = []; let last = ''; assert.equal(region.length, 1, 'one voice');
  const wait = (ms = 400) => { for (let n = 0; n < ms; n += 20) { clock += 20; t.mock.timers.tick(20); const {textContent: now} = region[0]; if (now && now !== last) heard.push(now); last = now; table.render(); } };
  const key = (name: string | undefined, rest = {}) => { const event = canvas.send(Object.assign(new Event('keydown', {cancelable: true}), {key: name, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, repeat: false, ...rest})); return event; };
  const press = (name: string | undefined, rest?: object) => { const event = key(name, rest); wait(); return event; };
  const outlined = () => { const ctx = canvas.context, from = []; ctx.stroke = (path?: Path2D) => from.push([ctx.strokeStyle, path]); canvas.fire('wheel', 5, 5, {deltaY: -1}); table.render(); return from.length > 0; };
  // The piece that is outlined, by where the outline is drawn. -1 for none.
  const marked = () => { const ctx = canvas.context, {translate} = ctx; let at: number[] | null = null, place: number[] | null = null; ctx.translate = (...to: [number,number]) => { at = to; }; ctx.stroke = (path?: Path2D) => { if (path) place = at; }; table.resize(); table.render(); ctx.translate = translate; return place ? required(table.state, 'table.state').pieces.findIndex((_, i) => Math.hypot(...it.at(i).map((v, n) => v - required(place, 'place')[n])) < 4) : -1; };
  return {...it, storage: required(it.storage, 'played puzzle storage'), heard, wait, key, press, outlined, marked, region: region[0], said: () => heard.splice(0)};
}
const moved = (before: ReturnType<typeof tipOut>, after: ReturnType<typeof tipOut>) => before.pieces.flatMap((p, i) => p.x !== after.pieces[i].x || p.y !== after.pieces[i].y || p.turn !== after.pieces[i].turn ? [i] : []);

test('choosing moves nothing, raises nothing and saves nothing, and is said once it settles', async t => {
  const {table, storage, press, key, wait, said, outlined} = await played(t), before = table.state, {writes} = storage;
  assert.equal(outlined(), false); said();
  press('ArrowRight'); assert.equal(outlined(), true); assert.equal(said().length, 1);
  for (let n = 0; n < 24; n++) { key(n % 8 < 4 ? 'ArrowRight' : 'ArrowDown', {repeat: n > 0}); wait(40); } assert.deepEqual(said(), [], 'not while it is held'); wait(); assert.equal(said().length, 1);
  press(' '); press(' '); assert.deepEqual(said(), ['Lifted.', 'Put down.']);
  assert.equal(table.state, before); assert.equal(storage.writes, writes);
});
test('going back returns to each piece the way it came', async t => {
  const {press, said} = await played(t); press('ArrowDown'); said();
  const there: string[] = [], back: string[] = []; for (const way of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowUp']) { press(way); there.push(said()[0]); }
  for (const way of ['ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowLeft']) { press(way); back.push(said()[0]); }
  assert.deepEqual(back.slice(0, 5), there.slice(0, 5).reverse());
});
test('Space or Enter lifts and puts down; arrows move it 5 mm, or 30 with Shift; and it is saved once, when it is put down', async t => {
  for (const lift of [' ', 'Enter']) {
    const {table, storage, press, record, said, cues} = await played(t, {reducedMotion: false}); press('ArrowRight'); const before = required(table.state, 'before'), {writes} = storage; said(); cues.length = 0;
    press(lift); press('ArrowRight'); const [index] = moved(before, required(table.state, 'puzzle state')), at = () => { const p = required(table.state, 'table.state').pieces[index], q = required(before, 'before').pieces[index]; return [p.x - q.x, p.y - q.y]; };
    assert.deepEqual(at(), [500, 0]); press('ArrowDown'); assert.deepEqual(at(), [500, 500]); press('ArrowLeft', {shiftKey: true}); assert.deepEqual(at(), [-2500, 500]); press('ArrowUp', {shiftKey: true}); assert.deepEqual(at(), [-2500, -2500]);
    for (let n = 0; n < 40; n++) press('ArrowUp', {repeat: true, shiftKey: true}); assert.equal(required(table.state, 'table.state').pieces[index].y, 0, 'never off the table');
    assert.equal(storage.writes, writes, 'nothing is written on the way'); assert.deepEqual(moved(before, required(table.state, 'puzzle state')), [index]);
    press(lift); assert.equal(storage.writes, required(writes, 'writes') + 1); assert.deepEqual(required(record('first'), 'record result').state, table.state); assert.deepEqual(cues, ['rest']);
    const words = said(); assert.equal(words[0], 'Lifted.'); assert.equal(words.at(-1), 'Put down.'); assert.equal(words.filter(w => w === 'Put down.').length, 1); assert.ok(words.slice(1, -1).every(w => /^(Upper|Middle|Lower|Centre)[a-z ]*\.$/.test(w)), `${words}`);
    t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('no key held down lifts, drops or turns anything', async t => {
  const {table, press, said} = await played(t); press('ArrowRight'); const before = table.state; said();
  for (const name of [' ', 'Enter', 'r', 'R']) for (let n = 0; n < 5; n++) assert.ok(press(name, {repeat: true}).defaultPrevented); assert.equal(table.state, before); assert.deepEqual(said(), []);
  press(' '); press('ArrowRight'); const inHand = table.state; for (const name of [' ', 'Enter']) for (let n = 0; n < 5; n++) press(name, {repeat: true});
  assert.equal(table.state, inHand); press('ArrowRight'); assert.notEqual(table.state, inHand, 'still in the hand');
});
test('R turns the chosen piece, lifted or not, and Shift turns it back', async t => {
  const {table, press, said, record} = await played(t); press('ArrowRight'); said(); const before = required(table.state, 'before');
  press('r'); const [index] = moved(before, required(table.state, 'puzzle state')); assert.equal(required(table.state, 'table.state').pieces[index].turn, (before.pieces[index].turn + 1) % 4); assert.deepEqual(required(record('first'), 'record result').state, table.state);
  press('R', {shiftKey: true}); assert.deepEqual(moved(before, required(table.state, 'puzzle state')), []); press('R', {shiftKey: true}); assert.equal(required(table.state, 'table.state').pieces[index].turn, (before.pieces[index].turn + 3) % 4);
  press(' '); press('r'); assert.deepEqual(moved(before, required(table.state, 'puzzle state')), []); press('ArrowRight'); assert.deepEqual(moved(before, required(table.state, 'puzzle state')), [index]);
  assert.deepEqual(said().slice(0, 5), ['Turned.', 'Turned.', 'Turned.', 'Lifted.', 'Turned.']);
});
test('plus, minus and 0 change the view about the chosen piece, and shortcuts are the browser\'s', async t => {
  const {table, press, key, wait, canvas} = await played(t), {scale} = required(table.view, 'puzzle view');
  press('+'); assert.ok(required(table.view, 'table.view').scale > scale); press('-'); assert.ok(Math.abs(required(table.view, 'table.view').scale - scale) < 1e-9); press('='); press('='); press('_'); assert.ok(required(table.view, 'table.view').scale > scale); press('0'); assert.deepEqual(table.view, wholeTable(LAPTOP));
  const {state, view} = table; for (const mod of ['ctrlKey', 'altKey', 'metaKey']) for (const name of ['+', '-', '0', 'r', 'ArrowLeft', ' ', 'Enter']) assert.equal(press(name, {[mod]: true}).defaultPrevented, false, `${mod} ${name}`);
  for (const name of ['Tab', 'Escape', 'a', 'w', 'PageDown', 'F5', 'Shift']) assert.equal(press(name).defaultPrevented, false, name); assert.equal(table.state, state); assert.deepEqual(table.view, view);
  for (const name of ['ArrowLeft', ' ', '+']) assert.ok(key(name).defaultPrevented, `${name} does not scroll the page`); wait(); assert.equal(canvas.tabIndex, 0);
});
test('the view follows the chosen piece and the one in the hand, clear of the buttons, the lid and the page\'s own', async t => {
  const it = await played(t, {size: PHONE, reducedMotion: true}), {table, press, key, wait, all, at} = it, LID = {left: 900, top: 20, right: 1420, bottom: 160, width: 520, height: 140};
  all(n => n.className === 'puzzle-tools')[0].getBoundingClientRect = () => ({left: 0, top: 730, height: 114}); press('+'); press('+');
  let state = table.state, last = -1; const clear = (index: number) => { const [x, y] = at(index), half = PIECE[0] / 200 * required(table.view, 'table.view').scale; assert.ok(x - half >= 0 && x + half <= PHONE.width && y - half >= 66 && y + half <= 730, `${x},${y}`); };
  for (const way of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp']) for (let n = 0; n < 3; n++) {
    press(way); press(' '); press('ArrowRight'); [last] = moved(required(state, 'state'), required(table.state, 'current puzzle')); clear(last); press('ArrowLeft'); press(' '); state = table.state;
  }
  press(' '); for (const [way, n] of [['ArrowRight', 45], ['ArrowUp', 30], ['ArrowLeft', 45], ['ArrowDown', 30]] as const) for (let i = 0; i < n; i++) { key(way, {shiftKey: true, repeat: i > 0}); wait(40); clear(last); }
  // The lid, on a screen with room for one.
  const view = {x: 60000, y: 33000, scale: 2}, box = [93000, 1000, 96000, 4000], free = [14, 80, 1426, 760], off = [LID.left, 0, 1440, LID.bottom], seen = showing(view, LAPTOP, box, free, off), [x0, y0] = toScreen(seen, LAPTOP, box), [x1] = toScreen(seen, LAPTOP, box.slice(2));
  assert.ok(x1 <= LID.left + .01 || y0 >= LID.bottom - .01); assert.ok(x0 >= 14); assert.equal(showing(view, LAPTOP, [59000, 32000, 61000, 34000], free, off), view, 'it does not move for what is already clear');
});
test('the view moves there gently, or at once with reduced motion', async t => {
  for (const reducedMotion of [false, true]) {
    const {table, press, key, wait, canvas} = await played(t, {reducedMotion, size: PHONE}); press('+'); press('ArrowRight'); const ctx = canvas.context, seen: number[] = []; ctx.translate = (...at: [number,number]) => seen.push(at[0] + at[1]);
    for (let n = 0; n < 6; n++) press('ArrowRight'); key('0'); const places = []; for (let n = 0; n < 20; n++) { seen.length = 0; wait(20); if (seen.length) places.push(seen[0]); }
    if (reducedMotion) assert.equal(places.length, 1); else assert.ok(places.length > 8, `${places.length} frames`); assert.deepEqual(table.view, wholeTable(PHONE)); t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('a key held down moves the piece evenly between its steps', async t => {
  const {press, key, wait, canvas, table} = await played(t, {reducedMotion: false}); press('ArrowRight'); press(' '); const xs: number[] = []; canvas.context.translate = (x: number) => xs.push(x); const places: number[] = [];
  for (let n = 0; n < 24; n++) { if (n % 2 === 0) key('ArrowRight', {repeat: n > 0}); xs.length = 0; wait(20); places.push(required(xs.at(-1), 'at result')); }
  const steps = places.slice(1).map((x, i) => x - places[i]), even = steps.slice(4), full = 5 * required(table.view, 'table.view').scale; assert.ok(Math.max(...even) < full * .75 && Math.min(...even) > full * .25, `${even.map(v => v.toFixed(1))} for ${full.toFixed(1)}`);
});

// Two neighbours side by side, 12 mm apart, and the rest at the far edge and the near one.
const pair = () => laid(3, i => i === 50 ? {x: 50000, y: 33000, turn: 0} : i === 51 ? {x: 50000 + PIECE[0] + 1200, y: 33000, turn: 0} : {x: 2000 + i % 100 * 1100, y: i < 100 ? 3000 : 63000, turn: 0});
test('a join is said once, however many it closes', async t => {
  const state = pair(); state.pieces[52] = {...state.pieces[50], group: 52, x: 50000 + 2 * PIECE[0] + 300};   // on the far side of where 51 goes
  const {table, press, said, cues, canvas, at} = await played(t, {state}); canvas.fire('pointerdown', ...at(51)); canvas.fire('pointerup', ...at(51)); said(); cues.length = 0;
  press(' '); press('ArrowLeft'); press('ArrowLeft'); press(' '); assert.deepEqual(groupOf(required(table.state, 'table.state'), 50), [50, 51, 52]); assert.deepEqual(cues, ['join']);
  assert.equal(said().filter(w => /Joined\./.test(w)).length, 1); press('r'); assert.deepEqual(said(), ['Turned.']); press('ArrowUp'); press('ArrowDown'); assert.match(required(said().at(-1), 'at result'), /^Joined pieces/);
});
test('the last piece says that the picture is complete and what comes next, and the button takes focus', async t => {
  const whole = Array.from({length: COUNT}, (_, i) => ({x: 31500 + i % COLS * 3000, y: 17812 + Math.floor(i / COLS) * 3375, turn: 0, group: 0}));
  whole[COUNT - 1] = {...whole[COUNT - 1], x: whole[COUNT - 1].x + 1000, group: COUNT - 1};
  const {table, press, said, wait, canvas, at, button, document} = await played(t, {state: {order: [...Array(COUNT).keys()], pieces: whole}}); canvas.focus();
  canvas.fire('pointerdown', ...at(COUNT - 1)); canvas.fire('pointerup', ...at(COUNT - 1)); said(); press(' '); press('ArrowLeft'); press(' ');
  assert.ok(isComplete(required(table.state, 'table.state'))); assert.equal(said().at(-1), 'Joined. The picture is complete. It can now be hung on the wall.'); assert.equal(document.activeElement, canvas);
  for (const name of ['ArrowLeft', ' ', 'r', 'Enter']) press(name); const {state} = table; wait(1500); assert.equal(document.activeElement, button('Hang it on the wall')); assert.equal(canvas.tabIndex, -1); assert.equal(table.state, state); assert.deepEqual(said(), []);
});

test('the last piece put down by going for the boxes or the lid leaves the finished picture on the table', async t => {
  const pieces = Array.from({length: COUNT}, (_, i) => ({x: 31500 + i % COLS * 3000, y: 17812 + Math.floor(i / COLS) * 3375, turn: 0, group: 0})); pieces[COUNT - 1] = {...pieces[COUNT - 1], x: pieces[COUNT - 1].x + 1000, group: COUNT - 1};
  for (const name of ['Choose another box', 'Look at the lid']) {
    const {table, press, said, canvas, at, button, wait, document} = await played(t, {state: {order: [...Array(COUNT).keys()], pieces}}); canvas.fire('pointerdown', ...at(COUNT - 1)); canvas.fire('pointerup', ...at(COUNT - 1)); said(); press(' '); press('ArrowLeft');
    button(name).focus(); button(name).click(); wait(); assert.ok(table.whole, name); assert.equal(table.boxes.shown, false); assert.equal(table.boxes.raised, null); assert.match(required(said().at(-1), 'at result'), /The picture is complete/); wait(1500); assert.equal(document.activeElement, button('Hang it on the wall')); t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('Escape puts down what a key has lifted, just where it is, and only then is there nothing left to close', async t => {
  const {table, press, record, said} = await played(t); press('ArrowRight'); press(' '); press('ArrowDown'); const there = required(table.state, 'table.state').pieces; said();
  assert.equal(table.back(), true); assert.deepEqual(required(table.state, 'table.state').pieces, there); assert.deepEqual(required(record('first'), 'record result').state.pieces, there); assert.equal(table.back(), false);
  const before = table.state; press('ArrowDown'); assert.equal(table.state, before, 'the next arrow chooses');
});
test('what a key has lifted is put down and kept on every way out', async t => {
  const outs = {hidden: ({document}: ReturnType<typeof page>) => { document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); }, closed: ({document}: ReturnType<typeof page>) => document.defaultView.dispatchEvent(new Event('pagehide')), left: ({table}: ReturnType<typeof page>) => table.close(), 'getting up': ({table}: ReturnType<typeof page>) => table.withdraw(), boxes: ({table}: ReturnType<typeof page>) => table.showBoxes(), lid: ({table}: ReturnType<typeof page>) => table.lookAtLid()};
  for (const [name, leave] of Object.entries(outs)) {
    const it = await played(t), {table, press, record} = it; press('ArrowRight'); press(' '); press('ArrowDown', {shiftKey: true}); press('ArrowRight'); const there = required(table.state, 'table.state').pieces;
    leave(it); assert.deepEqual(required(record('first'), 'record result').state.pieces, there, name); t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('wiped canvases leave it in the hand', async t => {
  const {table, press, canvas, made} = await played(t); press('ArrowRight'); press(' '); press('ArrowDown'); const {length} = made; canvas.fire('contextlost', 0, 0); canvas.fire('contextrestored', 0, 0); table.render();
  assert.ok(made.length > length); const before = required(table.state, 'before'); press('ArrowDown'); assert.equal(moved(before, required(table.state, 'puzzle state')).length, 1);
});

test('a pointer takes over from the keys, and the keys from a pointer', async t => {
  const {table, press, canvas, at, clear, record, outlined, said} = await played(t); press('ArrowRight'); press(' '); press('ArrowDown', {shiftKey: true});
  const first = required(table.state, 'puzzle state'), index = clear(), [x, y] = at(index); canvas.fire('pointerdown', x, y);
  assert.deepEqual(required(record('first'), 'record result').state.pieces, first.pieces, 'put down where it was, first'); canvas.fire('pointermove', x + 30, y); canvas.fire('pointerup', x + 30, y);
  assert.deepEqual(moved(first, required(table.state, 'current puzzle')), [index]); assert.equal(outlined(), false, 'a mouse needs no outline'); said();
  const before = required(table.state, 'before'); press(' '); assert.equal(outlined(), true); press('ArrowDown'); press(' '); assert.deepEqual(moved(before, required(table.state, 'puzzle state')), [index], 'the piece last touched is the one chosen');
  // While the mouse is holding, R turns what it holds and nothing else happens.
  const now = required(table.state, 'puzzle state'), [u, v] = at(index); canvas.fire('pointerdown', u, v); for (const name of ['ArrowDown', ' ', 'Enter', '+', '0']) press(name); assert.equal(table.state, now); press('r'); assert.equal(required(table.state, 'table.state').pieces[index].turn, (now.pieces[index].turn + 1) % 4);
  canvas.fire('pointermove', u + 20, v); canvas.fire('pointerup', u + 20, v); assert.deepEqual(moved(now, table.state), [index]);
});
test('the first arrow chooses near the middle of what is seen, also when what was last touched has gone out of sight', async t => {
  const view = {x: 30000, y: 20000, scale: 2.5}, {table, press, canvas, at, said} = await played(t, {state: tipOut(9), view}); press('ArrowRight'); assert.match(required(said().at(-1), 'at result'), /upper left/);
  const near = (x: number, y: number) => required(table.state, 'table.state').pieces.reduce((best, p, i, all) => Math.hypot(p.x - x, p.y - y) < Math.hypot(all[best].x - x, all[best].y - y) ? i : best, 0);
  canvas.fire('pointerdown', ...at(near(30000, 20000))); canvas.fire('pointerup', ...at(near(30000, 20000))); for (let n = 0; n < 9; n++) canvas.fire('wheel', 720, 420, {deltaY: 240});
  for (let n = 0; n < 40; n++) canvas.fire('wheel', 1439, 839, {deltaY: -240}); const {x, y} = required(table.view, 'current view'), gone = at(near(30000, 20000)); assert.ok(gone[0] < 0, `${gone}`); said(); press('ArrowUp'); assert.deepEqual(said(), [describePiece(required(table.state, 'table.state'), near(x, y))]);
});

test('the keys are mentioned once someone uses one, in place of the usual hint, and not aloud', async t => {
  const {table, press, line, said, canvas, at, clear, all} = await played(t); assert.equal(line(), 'Drag a piece. Double-click to turn it.'); assert.deepEqual(said(), []);
  press('ArrowRight'); assert.equal(line(), 'Arrow keys choose a piece. Space lifts it. R turns it.'); assert.equal(said().length, 1); press(' '); assert.ok(line()); press(' '); assert.equal(line(), ''); press('ArrowRight'); assert.equal(line(), '', 'once');
  const text = all(n => n.id === 'puzzle-keys')[0]; assert.equal(canvas.attributes['aria-describedby'], 'puzzle-keys'); for (const word of ['Arrow', 'Space', 'Enter', 'Shift', 'R ', 'Plus', '0', 'Escape']) assert.ok(text.textContent.includes(word), word);
  await table.open('second'); assert.equal(line(), 'Drag a piece. Double-click to turn it.'); const [x, y] = at(clear()); for (let n = 0; n < 2; n++) { canvas.fire('pointerdown', x, y, {at: 100 + n * 100}); canvas.fire('pointerup', x, y, {at: 150 + n * 100}); } assert.equal(line(), '');
});
test('the table can have focus only while there are pieces to move, and has a name', async t => {
  const {table, canvas, root, document, button, region, wait} = await played(t); assert.equal(document.activeElement, canvas); assert.equal(canvas.tabIndex, 0); assert.equal(canvas.attributes['aria-label'], 'Jigsaw table: First'); assert.equal(canvas.attributes.role, 'application');
  table.lookAtLid(); assert.equal(document.activeElement.textContent, 'Put it down'); table.back(); assert.equal(document.activeElement, button('Look at the lid'));
  table.showBoxes(); assert.equal(canvas.tabIndex, -1); assert.equal(canvas.attributes['aria-hidden'], 'true'); assert.match(document.activeElement.attributes['aria-label'], /^First/);
  wait(); assert.ok(region.textContent); await table.open('second'); assert.equal(region.textContent, '', 'what was said of the boxes is not left lying about'); assert.equal(document.activeElement, canvas); assert.equal(canvas.attributes['aria-hidden'], undefined); assert.equal(root.children.filter(n => n.inert).length, 0);
});
test('what is said while a lid is up is still said, and not twice', async t => {
  let broken = false; const {table, wait, said, region, line} = await played(t, {loadImage: async () => { if (broken) throw new Error('404'); return picture; }}); table.showBoxes(); wait(); said(); broken = true;
  table.pickUp('second'); assert.equal(region.inert, false); await assert.rejects(table.open('second')); wait(); assert.deepEqual(said(), ["This box won't open just now."]); table.back(); wait(); assert.equal(line(), 'Pick up a box to look at it.'); assert.deepEqual(said(), []);
});

// ——— The outline ———

test('the outline goes round a group and not across it, under whatever lies on top, and gives a hidden piece no shape', () => {
  page(); const cut = cutEdges(1041), sprites = makeSprites(picture, cut), view = firstView(LAPTOP);
  const strokes = (state: ReturnType<typeof tipOut>, chosen: {index:number; hidden:boolean} | null, more = {}) => { const ctx = context(), out: [CanvasRenderingContext2D["strokeStyle"],number][] = []; let drawn = 0; const real = ctx.drawImage; ctx.drawImage = () => { drawn++; }; ctx.arc = () => out.push(['ring', drawn]); ctx.stroke = (path?: Path2D) => { if (path) out.push([ctx.strokeStyle, drawn]); }; drawTable(ctx, {state, sprites, view, screen: LAPTOP, chosen, ...more}); return {out, drawn, real}; };
  const state = laid(3, (i, p) => i === 50 ? {x: 50000, y: 33000, turn: 0} : i === 51 ? {x: 53000, y: 33000, turn: 0, group: 50} : p); state.order = [50, 51, ...state.order.filter(i => i !== 50 && i !== 51)];
  assert.equal(strokes(state, null).out.length, 0); const two = strokes(state, {index: 51, hidden: false}); assert.equal(two.out.length, 2 * 6, 'three free sides each, dark and then light'); assert.ok(two.out[0][0] !== required(two.out.at(-1), 'at result')[0]); assert.ok(required(two.out.at(-1), 'at result')[1] < two.drawn - 100, 'the rest is drawn over it');
  const loose = strokes(state, {index: 9, hidden: false}); assert.equal(loose.out.length, 8);
  const hidden = strokes(state, {index: 9, hidden: true}); assert.deepEqual(hidden.out.map(o => o[0]), ['ring', 'ring']); assert.equal(hidden.out[0][1], hidden.drawn, 'over everything');
  assert.equal(strokes(state, {index: 9, hidden: false}, {held: {index: 9, lift: 1}, only: 'still'}).out.length, 0); assert.equal(strokes(state, {index: 9, hidden: false}, {held: {index: 9, lift: 1}, only: 'held'}).out.length, 8);
});
test('only a piece almost wholly beneath others counts as hidden', async t => {
  const state = pair(); state.pieces[50] = {...state.pieces[50], x: 51000}; state.pieces[51] = {...state.pieces[51], x: 51000}; state.order = [50, 51, ...state.order.filter(i => i !== 50 && i !== 51)];
  const {table, press, canvas} = await played(t, {state}); const ctx = canvas.context, rings = () => { let n = 0; ctx.arc = () => { n++; }; canvas.fire('wheel', 700, 420, {deltaY: -1}); table.render(); return n; };
  press('ArrowRight'); const one = rings(); press('ArrowRight'); const other = rings(); assert.deepEqual([one, other].sort(), [0, 2]);
});

// ——— Reduced motion ———

// How far the drawing had to go for each frame of the last so many ms: the places the last piece drawn was put.
const drawn = (canvas: ReturnType<typeof page>["canvas"], wait: (ms: number) => void, ms: number) => { const places: string[] = []; let at: string | null = null; canvas.context.translate = (x: number, y: number) => { at = `${x.toFixed(2)},${y.toFixed(2)}`; }; canvas.context.rotate = (angle: number) => { at += `,${angle.toFixed(3)}`; }; for (let n = 0; n < ms; n += 20) { at = null; wait(20); if (at && places.at(-1) !== at) places.push(at); } return places; };
test('with reduced motion a step, a lift and a turn by key are drawn once, where they end', async t => {
  for (const reducedMotion of [false, true]) {
    const {press, key, wait, canvas} = await played(t, {reducedMotion}); press('ArrowRight');
    for (const [name, what] of [[' ', 'lift'], ['ArrowRight', 'step'], ['r', 'turn'], [' ', 'put down']] as const) { key(name); const places = drawn(canvas, wait, 400); if (reducedMotion) assert.ok(places.length <= 1, `${what}: ${places.length}`); else assert.ok(places.length > 2, `${what} moves otherwise: ${places.length}`); }
    t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('switched on at the table, whatever is moving is where it was going', async t => {
  const {table, press, key, wait, canvas} = await played(t, {reducedMotion: false, size: PHONE}); press('+'); press('+'); press('ArrowRight');
  for (const [name, what] of [['0', 'the view'], [' ', 'a lift'], ['ArrowRight', 'a step'], ['r', 'a turn'], [' ', 'putting down']] as const) { key(name); wait(20); table.reducedMotion = true; const places = drawn(canvas, wait, 400); assert.ok(places.length <= 1, `${what}: ${places.length}`); table.reducedMotion = false; }
  assert.deepEqual(table.view, wholeTable(PHONE));
  let ended = 0; table.root.getAnimations = () => [{finish() { ended++; }}]; table.reducedMotion = true; assert.equal(ended, 1, 'a lid on its way too'); assert.equal(table.boxes.reducedMotion, true);
});
test('switched on while the table comes near or goes back, it is there', async t => {
  const {table, wait, canvas} = await played(t, {reducedMotion: false, size: PHONE}); table.close(); await table.begin({whole: true}); wait(40);
  assert.ok(table.approach() > 0); wait(60); assert.equal(table.arrived, false); table.reducedMotion = true; assert.equal(table.arrived, true, 'near'); assert.ok(drawn(canvas, wait, 400).length <= 1); assert.equal(table.arrived, true);
  table.reducedMotion = false; assert.ok(table.withdraw() > 0); wait(60); table.reducedMotion = true; assert.equal(table.arrived, false, 'and not on the way back'); assert.ok(drawn(canvas, wait, 400).length <= 1);
});

// ——— The view ———

const near = (state: ReturnType<typeof tipOut>, x: number, y: number) => state.pieces.reduce((best, p, i, all) => Math.hypot(p.x - x, p.y - y) < Math.hypot(all[best].x - x, all[best].y - y) ? i : best, 0);
const click = ({canvas, at}: {canvas: ReturnType<typeof page>['canvas']; at(index: number): readonly number[]}, index: number) => {
  const [x, y] = at(index);
  canvas.fire('pointerdown', x, y);
  canvas.fire('pointerup', x, y);
};
// Whether a piece is wholly within [left, top, right, bottom] in px.
const within = ({table, at}: ReturnType<typeof page>, index: number, [x0, y0, x1, y1]: readonly number[]) => { const [x, y] = at(index), [w, h] = PIECE.map(v => v / 200 * required(table.view, 'table.view').scale); return x - w >= x0 - .01 && y - h >= y0 - .01 && x + w <= x1 + .01 && y + h <= y1 + .01; };
test('the keys keep the chosen piece out from under the lid', async t => {
  const state = laid(3, (i, p) => i === 50 ? {x: 60000, y: 30000} : {x: p.x, y: p.y < 40000 ? p.y + 26000 : p.y}), view = {x: 40000, y: 41000, scale: 3}, it = await played(t, {state, view}), {table, press, at} = it;
  table.boxes.rest.getBoundingClientRect = () => ({left: 1190, top: 16, right: 1418, bottom: 184, width: 228, height: 168}); assert.equal(table.boxes.rest.hidden, false);
  const [x, y] = at(50); assert.ok(x > 1190 && x < 1418 && y > 16 && y < 184, `it begins there: ${x},${y}`); click(it, 50); press(' ');
  assert.ok(within(it, 50, [0, 66, 1190, 840]) || within(it, 50, [0, 184, 1440, 840]), `${at(50)}`);
});
test('the view follows a turn, and a window that changes shape', async t => {
  const state = tipOut(9), index = near(state, 60000, 33000), {x, y} = state.pieces[index], it = await played(t, {state, view: {x: x - 25000, y, scale: 2.7}}), {table, press} = it, clear = [14, 66, 1426, 840];
  assert.equal(within(it, index, clear), false); click(it, index); press('r'); assert.equal(within(it, index, clear), true, 'turned');
  press('ArrowRight'); press('ArrowLeft'); it.root.size = {width: 700, height: 600}; const [sx] = toScreen(required(table.view, 'table.view'), it.root.size, [x, y]); assert.ok(sx > 680, `it would be out at ${sx}`); table.resize(); it.wait(); assert.equal(within(it, index, [14, 66, 686, 586]), true, 'and the window made smaller');
});
test('zooming by key or button keeps the chosen piece where it is', async t => {
  const state = tipOut(9), view = {x: 60000, y: 33000, scale: 1.3}, it = await played(t, {state, view}), index = near(state, 45000, 25000), {press, at, button, table} = it; click(it, index); press(' '); press(' ');
  const [x, y] = at(index); for (const zoom of [() => press('+'), () => { button('Zoom in').click(); it.wait(); }]) { const {scale} = required(table.view, 'puzzle view'); zoom(); assert.ok(required(table.view, 'table.view').scale > scale); const [u, v] = at(index); assert.ok(Math.hypot(u - x, v - y) < 1, `${u - x},${v - y}`); }
});
test('of a group too large for the screen, the piece that was chosen is the one kept clear', async t => {
  const row = laid(3, i => i >= 40 && i < 60 ? {x: 25000 + (i - 40) * PIECE[0], y: 33000, turn: 0, group: 40} : {x: 2000 + i % 100 * 1100, y: i < 100 ? 3000 : 63000, turn: 0});
  for (const [index, x] of [[41, 40000], [58, 67000]]) { const it = await played(t, {state: row, view: {x, y: 33000, scale: 4}}); click(it, index); it.press(' '); assert.equal(within(it, index, [0, 66, 1440, 840]), true, `${index} at ${it.at(index)}`); t.mock.restoreAll(); t.mock.timers.reset(); }
});

// ——— Which piece, and whose hand ———

test('once a piece has moved, the way back is worked out anew', async t => {
  const state = laid(3, (i, p) => i === 50 ? {x: 50000, y: 30000, turn: 0} : i === 51 ? {x: 60000, y: 30000, turn: 0} : i === 90 ? {x: 52000, y: 42000, turn: 0} : {x: 2000 + i % 100 * 1100, y: i < 100 ? 3000 : 63000, turn: 0}), it = await played(t, {state}), {press, marked, table} = it;
  click(it, 50); press('ArrowRight'); assert.equal(marked(), 51); press('ArrowLeft'); assert.equal(marked(), 50); press('ArrowRight'); press(' '); for (let n = 0; n < 4; n++) press('ArrowDown', {shiftKey: true}); press(' '); assert.equal(marked(), 51);
  const to = nearestPiece(required(table.state, 'table.state'), 51, LEFT); assert.equal(to, 90); press('ArrowLeft'); assert.equal(marked(), to);
});
test('nothing is chosen on the next puzzle, or on this one tipped out again', async t => {
  for (const next of [(table: ReturnType<typeof page>['table']) => table.open('second'), (table: ReturnType<typeof page>['table']) => table.startAgain('first', 'closed')]) {
    const {table, press, marked, outlined, wait} = await played(t); for (let n = 0; n < 4; n++) press('ArrowRight'); assert.ok(marked() >= 0); next(table); await new Promise(done => setImmediate(done)); await new Promise(done => setImmediate(done)); wait(); assert.equal(outlined(), false);
    const {state, view} = table; press(' '); assert.equal(marked(), near(required(state, 'state'), required(view, 'view').x, required(view, 'view').y)); assert.equal(table.state, state); press('ArrowRight'); assert.equal(table.state, state, 'it was chosen and not lifted'); t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('the ring shows for the keys and never for a pointer, however focus comes', async t => {
  const it = await played(t), {canvas, press, line, document, table, wait} = it, ring = () => canvas.className === 'keyed', other = () => { document.activeElement = it.button('Zoom in'); }, back = () => { document.activeElement = canvas; canvas.dispatchEvent(new Event('focus')); };
  assert.equal(ring(), false); back(); assert.equal(ring(), false, 'nobody has used a key'); assert.match(line(), /^Drag/);
  press('ArrowRight'); assert.equal(ring(), true); click(it, it.clear()); assert.equal(ring(), false, 'a hand on the table');
  other(); back(); assert.equal(ring(), false, 'as in coming back from another tab'); press('Tab', {ctrlKey: true}); press('Meta', {metaKey: true}); press('Control', {ctrlKey: true}); back(); assert.equal(ring(), false, 'which is not a key used here');
  it.button('Zoom in').send(Object.assign(new Event('keydown'), {key: 'Tab'})); back(); assert.equal(ring(), true, 'tabbed to');
  // Got up by Escape, and sat down again by mouse.
  press('Escape'); table.withdraw(); table.close(); document.defaultView.dispatchEvent(new Event('pointerdown')); await table.open('first'); back(); wait(); assert.equal(ring(), false); assert.match(line(), /^Drag/, 'nor are the keys mentioned');
  table.close(); document.defaultView.dispatchEvent(Object.assign(new Event('keydown'), {key: 'Enter'})); await table.open('first'); back(); assert.equal(ring(), true); assert.match(line(), /^Arrow keys/);
});
test('a key without a name does nothing', async t => {
  const {press, table} = await played(t), {view} = table; for (const name of ['', '=-', '+=', undefined]) assert.equal(press(name).defaultPrevented, false, String(name)); assert.deepEqual(table.view, view);
});
test('a piece with two parts in five to be seen has its own outline, and one with a single part a ring', async t => {
  const at: Record<number, number[]> = {50: [51000, 33000], 51: [51700, 33000], 52: [50300, 34200]};
  for (const [name, over, ring] of [['two parts', [51], 0], ['one', [51, 52], 2]] as const) {   // 51 leaves its left side to be seen, and 52 covers the lower half of that
    const state = laid(3, i => i === 50 || over.some(index => index === i) ? {x: at[i][0], y: at[i][1], turn: 0} : {x: 2000 + i % 100 * 1100, y: i < 100 ? 3000 : 63000, turn: 0}); state.order = [50, ...state.order.filter(i => i !== 50)];
    const {press, canvas, table, marked} = await played(t, {state}); const way = [LEFT, UP, RIGHT, DOWN].findIndex(way => nearestPiece(state, required(over.at(-1), 'top piece'), way) === 50); click({canvas, at: (i: number) => toScreen(required(table.view, 'table.view'), LAPTOP, [state.pieces[i].x + (i === 51 ? 1000 : -1000), state.pieces[i].y + 1100])}, required(over.at(-1), 'top piece'));
    let rings = 0; canvas.context.arc = () => { rings++; }; press(['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'][way]); rings = 0; table.resize(); table.render(); assert.equal(rings, ring, name); if (!ring) assert.equal(marked(), 50); t.mock.restoreAll(); t.mock.timers.reset();
  }
});

// ——— Said once, in order, and when it can be heard ———

test('what is said while the table is out of reach is heard once it is within it, once', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const wrong = async () => { throw new Error('404'); }, SHUT = "This box won't open just now.", INVITE = 'Pick up a box to look at it.';
  for (const [name, options, words] of [['the boxes', {}, INVITE], ['a picture that will not load', {loadImage: wrong, storage: store({...saved(tipOut(9)), [JIGSAW_KEY]: JSON.stringify({version: 1, open: 'first'})})}, `${SHUT} ${INVITE}`]] as const) {
    const it = page(options), {table, root, all} = it, [region] = all(n => n.attributes.role === 'status'), heard: string[] = []; let last = ''; const listen = (ms: number) => { for (let n = 0; n < ms; n += 20) { t.mock.timers.tick(20); if (region.textContent && region.textContent !== last) heard.push(region.textContent); last = region.textContent; } };
    table.shut(); assert.equal(root.inert, true); const coming = table.begin({whole: true, waiting() {}}); await coming; listen(3000); assert.deepEqual(heard, [], `${name}: not before`); table.wake(); assert.equal(root.inert, false); assert.equal(region.textContent, '', 'it is there, empty, before it speaks'); listen(100); assert.deepEqual(heard, []); listen(1000); assert.deepEqual(heard, [words], name);
    assert.equal(it.line(), options.loadImage ? SHUT : INVITE); assert.match(required(it.document.activeElement, 'it.document.activeElement').attributes['aria-label'], /^First/); required(it.document.activeElement, 'it.document.activeElement').send(Object.assign(new Event('keydown'), {key: 'Tab'})); listen(1000); assert.equal(it.line(), INVITE); assert.equal(heard.length, 1, 'and is not said again');
    table.shut(); table.putDown(); table.close(); listen(1000); assert.equal(heard.length, 1);
  }
});
test('a piece is heard to go down before what another tab has done to the puzzle', async t => {
  for (const does of ['ArrowDown', 'r']) {   // moved, and only turned in the hand
    const {table, storage, press, said} = await played(t); press('ArrowRight'); press(' ');
    const pieces = Array.from({length: COUNT}, (_, i) => ({x: 31500 + i % COLS * 3000, y: 17812 + Math.floor(i / COLS) * 3375, turn: 0, group: 0})), other = new JigsawMemory({storage, ids: ['first']}); other.load('first'); for (let n = 0; n < 3; n++) other.save('first', {state: {order: [...Array(COUNT).keys()], pieces}, view: null, done: 5});
    press(does); said(); press(' '); assert.equal(said().join(' '), 'Put down. The picture is complete. It can now be hung on the wall.'); assert.equal(table.whole, 'first'); t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('that nothing is being kept is told to someone who can see it, not to one arriving or on the way out', async t => {
  const storage = store(saved(tipOut(9))), {table, line, press, wait, said, root, document} = await played(t, {storage}); storage.setItem = () => { throw new Error('full'); }; const told = () => line() === "This browser isn't keeping your puzzle.";
  press('ArrowRight'); press(' '); press('ArrowDown'); table.shut(); table.putDown(); table.withdraw(); wait(); assert.equal(told(), false); said(); table.close();
  table.shut(); await table.open('first'); wait(); assert.equal(told(), false, 'not yet to be seen'); document.hidden = true; table.wake(); wait(); assert.equal(told(), false, 'nor in a hidden tab'); document.hidden = false; wait(); assert.equal(told(), true); assert.equal(said().filter(w => /isn't keeping/.test(w)).length, 1); assert.equal(root.inert, false);
});
