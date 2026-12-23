import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLS, COUNT, PIECE, TABLE, cutEdges, groupOf, isComplete, move, pack, putDown, tipOut, turn } from '../shared/jigsaw.js';
import { JIGSAW_KEY } from '../public/space/jigsaw/memory.js';
import { describePiece, nearestPiece } from '../public/space/jigsaw/index.js';
import { drawTable, makeSprites } from '../public/space/jigsaw/table-draw.js';
import { fitScale, firstView, showing, toScreen, wholeTable } from '../public/space/jigsaw/table-view.js';
import { LAPTOP, context, page, picture, store } from './jigsaw-page.js';

const RIGHT = [1, 0], DOWN = [0, 1], LEFT = [-1, 0], UP = [0, -1], WAYS = [RIGHT, DOWN, LEFT, UP], PHONE = {width: 390, height: 844};
const random = seed => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

// ——— Every piece can be reached ———

// Joined by the game's own rules: `tries` pieces, one after another, brought to a neighbour.
function partJoined(seed, tries) {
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
const laid = (seed, place) => { const state = tipOut(seed); return {...state, pieces: state.pieces.map((p, i) => ({...p, ...place(i, p)}))}; };
const things = state => new Set(state.pieces.map(p => p.group)).size;
// From everywhere at once: the least that any start reaches. `forward` never turns straight back, since that arrow goes back the way it came.
function least(state, forward) {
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
const next = random(77), LAYOUTS = {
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
    const to = nearestPiece(state, i, WAYS[w]), {x, y} = state.pieces[i], past = q => (q.x - x) * wx + (q.y - y) * wy;
    if (to < 0) assert.ok(state.pieces.every(q => q.group === state.pieces[i].group || past(q) <= 2), name);
    else { assert.ok(past(state.pieces[to]) >= -2, name); assert.notEqual(state.pieces[to].group, state.pieces[i].group, name); }
  });
  const rows = LAYOUTS['in rows']; assert.deepEqual(WAYS.map(way => nearestPiece(rows, 45, way)), [46, 65, 44, 25]); assert.deepEqual([nearestPiece(rows, 0, LEFT), nearestPiece(rows, 0, UP)], [-1, -1]);
});

// ——— What is said ———

test('a piece is described by its kind, whether it is loose, and roughly where it lies', () => {
  const state = laid(3, () => ({x: 60000, y: 33000})), put = (i, x, y) => { state.pieces[i] = {x, y, turn: 0, group: i}; return describePiece(state, i); };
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

const saved = (state, view = null) => ({[`${JIGSAW_KEY}:first`]: JSON.stringify(pack('first', state, {rev: 1, view, done: null}))});
// A page with a puzzle on the table, its keys, a clock turned by hand, and all that has been said.
async function played(t, {state, view, ...options} = {}) {
  t.mock.timers.enable({apis: ['setTimeout']}); let clock = 1000; t.mock.method(performance, 'now', () => clock);
  const it = page({...(state && {storage: store(saved(state, view))}), ...options}), {table, canvas, root} = it; await table.open('first'); table.render();
  const region = it.all(n => n.attributes.role === 'status'), heard = []; let last = ''; assert.equal(region.length, 1, 'one voice');
  const wait = (ms = 400) => { for (let n = 0; n < ms; n += 20) { clock += 20; t.mock.timers.tick(20); const {textContent: now} = region[0]; if (now && now !== last) heard.push(now); last = now; table.render(); } };
  const key = (name, rest = {}) => { const event = canvas.send(Object.assign(new Event('keydown', {cancelable: true}), {key: name, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, repeat: false, ...rest})); return event; };
  const press = (name, rest) => { const event = key(name, rest); wait(); return event; };
  const outlined = () => { const ctx = canvas.context, from = []; ctx.stroke = path => from.push([ctx.strokeStyle, path]); canvas.fire('wheel', 5, 5, {deltaY: -1}); table.render(); return from.length > 0; };
  return {...it, heard, wait, key, press, outlined, region: region[0], said: () => heard.splice(0)};
}
const moved = (before, after) => before.pieces.flatMap((p, i) => p.x !== after.pieces[i].x || p.y !== after.pieces[i].y || p.turn !== after.pieces[i].turn ? [i] : []);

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
  const [there, back] = [[], []]; for (const way of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowUp']) { press(way); there.push(said()[0]); }
  for (const way of ['ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowLeft']) { press(way); back.push(said()[0]); }
  assert.deepEqual(back.slice(0, 5), there.slice(0, 5).reverse());
});
test('Space or Enter lifts and puts down; arrows move it 5 mm, or 30 with Shift; and it is saved once, when it is put down', async t => {
  for (const lift of [' ', 'Enter']) {
    const {table, storage, press, record, said, cues} = await played(t, {reducedMotion: false}); press('ArrowRight'); const before = table.state, {writes} = storage; said(); cues.length = 0;
    press(lift); press('ArrowRight'); const [index] = moved(before, table.state), at = () => { const p = table.state.pieces[index], q = before.pieces[index]; return [p.x - q.x, p.y - q.y]; };
    assert.deepEqual(at(), [500, 0]); press('ArrowDown'); assert.deepEqual(at(), [500, 500]); press('ArrowLeft', {shiftKey: true}); assert.deepEqual(at(), [-2500, 500]); press('ArrowUp', {shiftKey: true}); assert.deepEqual(at(), [-2500, -2500]);
    for (let n = 0; n < 40; n++) press('ArrowUp', {repeat: true, shiftKey: true}); assert.equal(table.state.pieces[index].y, 0, 'never off the table');
    assert.equal(storage.writes, writes, 'nothing is written on the way'); assert.deepEqual(moved(before, table.state), [index]);
    press(lift); assert.equal(storage.writes, writes + 1); assert.deepEqual(record('first').state, table.state); assert.deepEqual(cues, ['rest']);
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
  const {table, press, said, record} = await played(t); press('ArrowRight'); said(); const before = table.state;
  press('r'); const [index] = moved(before, table.state); assert.equal(table.state.pieces[index].turn, (before.pieces[index].turn + 1) % 4); assert.deepEqual(record('first').state, table.state);
  press('R', {shiftKey: true}); assert.deepEqual(moved(before, table.state), []); press('R', {shiftKey: true}); assert.equal(table.state.pieces[index].turn, (before.pieces[index].turn + 3) % 4);
  press(' '); press('r'); assert.deepEqual(moved(before, table.state), []); press('ArrowRight'); assert.deepEqual(moved(before, table.state), [index]);
  assert.deepEqual(said().slice(0, 5), ['Turned.', 'Turned.', 'Turned.', 'Lifted.', 'Turned.']);
});
test('plus, minus and 0 change the view about the chosen piece, and shortcuts are the browser\'s', async t => {
  const {table, press, key, wait, canvas} = await played(t), {scale} = table.view;
  press('+'); assert.ok(table.view.scale > scale); press('-'); assert.ok(Math.abs(table.view.scale - scale) < 1e-9); press('='); press('='); press('_'); assert.ok(table.view.scale > scale); press('0'); assert.deepEqual(table.view, wholeTable(LAPTOP));
  const {state, view} = table; for (const mod of ['ctrlKey', 'altKey', 'metaKey']) for (const name of ['+', '-', '0', 'r', 'ArrowLeft', ' ', 'Enter']) assert.equal(press(name, {[mod]: true}).defaultPrevented, false, `${mod} ${name}`);
  for (const name of ['Tab', 'Escape', 'a', 'w', 'PageDown', 'F5', 'Shift']) assert.equal(press(name).defaultPrevented, false, name); assert.equal(table.state, state); assert.deepEqual(table.view, view);
  for (const name of ['ArrowLeft', ' ', '+']) assert.ok(key(name).defaultPrevented, `${name} does not scroll the page`); wait(); assert.equal(canvas.tabIndex, 0);
});
test('the view follows the chosen piece and the one in the hand, clear of the buttons, the lid and the page\'s own', async t => {
  const it = await played(t, {size: PHONE, reducedMotion: true}), {table, press, key, wait, all, at} = it, LID = {left: 900, top: 20, right: 1420, bottom: 160, width: 520, height: 140};
  all(n => n.className === 'puzzle-tools')[0].getBoundingClientRect = () => ({left: 0, top: 730, height: 114}); press('+'); press('+');
  let state = table.state, last = -1; const clear = index => { const [x, y] = at(index), half = PIECE[0] / 200 * table.view.scale; assert.ok(x - half >= 0 && x + half <= PHONE.width && y - half >= 66 && y + half <= 730, `${x},${y}`); };
  for (const way of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp']) for (let n = 0; n < 3; n++) {
    press(way); press(' '); press('ArrowRight'); [last] = moved(state, table.state); clear(last); press('ArrowLeft'); press(' '); state = table.state;
  }
  press(' '); for (const [way, n] of [['ArrowRight', 45], ['ArrowUp', 30], ['ArrowLeft', 45], ['ArrowDown', 30]]) for (let i = 0; i < n; i++) { key(way, {shiftKey: true, repeat: i > 0}); wait(40); clear(last); }
  // The lid, on a screen with room for one.
  const view = {x: 60000, y: 33000, scale: 2}, box = [93000, 1000, 96000, 4000], free = [14, 80, 1426, 760], off = [LID.left, 0, 1440, LID.bottom], seen = showing(view, LAPTOP, box, free, off), [x0, y0] = toScreen(seen, LAPTOP, box), [x1] = toScreen(seen, LAPTOP, box.slice(2));
  assert.ok(x1 <= LID.left + .01 || y0 >= LID.bottom - .01); assert.ok(x0 >= 14); assert.equal(showing(view, LAPTOP, [59000, 32000, 61000, 34000], free, off), view, 'it does not move for what is already clear');
});
test('the view moves there gently, or at once with reduced motion', async t => {
  for (const reducedMotion of [false, true]) {
    const {table, press, key, wait, canvas} = await played(t, {reducedMotion, size: PHONE}); press('+'); press('ArrowRight'); const ctx = canvas.context, seen = []; ctx.translate = (...at) => seen.push(at[0] + at[1]);
    for (let n = 0; n < 6; n++) press('ArrowRight'); key('0'); const places = []; for (let n = 0; n < 20; n++) { seen.length = 0; wait(20); if (seen.length) places.push(seen[0]); }
    if (reducedMotion) assert.equal(places.length, 1); else assert.ok(places.length > 8, `${places.length} frames`); assert.deepEqual(table.view, wholeTable(PHONE)); t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('a key held down moves the piece evenly between its steps', async t => {
  const {press, key, wait, canvas, table} = await played(t, {reducedMotion: false}); press('ArrowRight'); press(' '); const xs = []; canvas.context.translate = x => xs.push(x); const places = [];
  for (let n = 0; n < 24; n++) { if (n % 2 === 0) key('ArrowRight', {repeat: n > 0}); xs.length = 0; wait(20); places.push(xs.at(-1)); }
  const steps = places.slice(1).map((x, i) => x - places[i]), even = steps.slice(4), full = 5 * table.view.scale; assert.ok(Math.max(...even) < full * .75 && Math.min(...even) > full * .25, `${even.map(v => v.toFixed(1))} for ${full.toFixed(1)}`);
});

// Two neighbours side by side, 12 mm apart, and the rest at the far edge and the near one.
const pair = () => laid(3, i => i === 50 ? {x: 50000, y: 33000, turn: 0} : i === 51 ? {x: 50000 + PIECE[0] + 1200, y: 33000, turn: 0} : {x: 2000 + i % 100 * 1100, y: i < 100 ? 3000 : 63000, turn: 0});
test('a join is said once, however many it closes', async t => {
  const state = pair(); state.pieces[52] = {...state.pieces[50], group: 52, x: 50000 + 2 * PIECE[0] + 300};   // on the far side of where 51 goes
  const {table, press, said, cues, canvas, at} = await played(t, {state}); canvas.fire('pointerdown', ...at(51)); canvas.fire('pointerup', ...at(51)); said(); cues.length = 0;
  press(' '); press('ArrowLeft'); press('ArrowLeft'); press(' '); assert.deepEqual(groupOf(table.state, 50), [50, 51, 52]); assert.deepEqual(cues, ['join']);
  assert.equal(said().filter(w => /Joined\./.test(w)).length, 1); press('r'); assert.deepEqual(said(), ['Turned.']); press('ArrowUp'); press('ArrowDown'); assert.match(said().at(-1), /^Joined pieces/);
});
test('the last piece says that the picture is complete and what comes next, and the button takes focus', async t => {
  const whole = Array.from({length: COUNT}, (_, i) => ({x: 31500 + i % COLS * 3000, y: 17812 + Math.floor(i / COLS) * 3375, turn: 0, group: 0}));
  whole[COUNT - 1] = {...whole[COUNT - 1], x: whole[COUNT - 1].x + 1000, group: COUNT - 1};
  const {table, press, said, wait, canvas, at, button, document} = await played(t, {state: {order: [...Array(COUNT).keys()], pieces: whole}}); canvas.focus();
  canvas.fire('pointerdown', ...at(COUNT - 1)); canvas.fire('pointerup', ...at(COUNT - 1)); said(); press(' '); press('ArrowLeft'); press(' ');
  assert.ok(isComplete(table.state)); assert.equal(said().at(-1), 'Joined. The picture is complete. It can now be hung on the wall.'); assert.equal(document.activeElement, canvas);
  for (const name of ['ArrowLeft', ' ', 'r', 'Enter']) press(name); const {state} = table; wait(1500); assert.equal(document.activeElement, button('Hang it on the wall')); assert.equal(canvas.tabIndex, -1); assert.equal(table.state, state); assert.deepEqual(said(), []);
});

test('the last piece put down by going for the boxes or the lid leaves the finished picture on the table', async t => {
  const pieces = Array.from({length: COUNT}, (_, i) => ({x: 31500 + i % COLS * 3000, y: 17812 + Math.floor(i / COLS) * 3375, turn: 0, group: 0})); pieces[COUNT - 1] = {...pieces[COUNT - 1], x: pieces[COUNT - 1].x + 1000, group: COUNT - 1};
  for (const name of ['Choose another box', 'Look at the lid']) {
    const {table, press, said, canvas, at, button, wait, document} = await played(t, {state: {order: [...Array(COUNT).keys()], pieces}}); canvas.fire('pointerdown', ...at(COUNT - 1)); canvas.fire('pointerup', ...at(COUNT - 1)); said(); press(' '); press('ArrowLeft');
    button(name).focus(); button(name).click(); wait(); assert.ok(table.whole, name); assert.equal(table.boxes.shown, false); assert.equal(table.boxes.raised, null); assert.match(said().at(-1), /The picture is complete/); wait(1500); assert.equal(document.activeElement, button('Hang it on the wall')); t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('Escape puts down what a key has lifted, just where it is, and only then is there nothing left to close', async t => {
  const {table, press, record, said} = await played(t); press('ArrowRight'); press(' '); press('ArrowDown'); const there = table.state.pieces; said();
  assert.equal(table.back(), true); assert.deepEqual(table.state.pieces, there); assert.deepEqual(record('first').state.pieces, there); assert.equal(table.back(), false);
  const before = table.state; press('ArrowDown'); assert.equal(table.state, before, 'the next arrow chooses');
});
test('what a key has lifted is put down and kept on every way out', async t => {
  const outs = {hidden: ({document}) => { document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); }, closed: ({document}) => document.defaultView.dispatchEvent(new Event('pagehide')), left: ({table}) => table.close(), 'getting up': ({table}) => table.withdraw(), boxes: ({table}) => table.showBoxes(), lid: ({table}) => table.lookAtLid()};
  for (const [name, leave] of Object.entries(outs)) {
    const it = await played(t), {table, press, record} = it; press('ArrowRight'); press(' '); press('ArrowDown', {shiftKey: true}); press('ArrowRight'); const there = table.state.pieces;
    leave(it); assert.deepEqual(record('first').state.pieces, there, name); t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('wiped canvases leave it in the hand', async t => {
  const {table, press, canvas, made} = await played(t); press('ArrowRight'); press(' '); press('ArrowDown'); const {length} = made; canvas.fire('contextlost', 0, 0); canvas.fire('contextrestored', 0, 0); table.render();
  assert.ok(made.length > length); const before = table.state; press('ArrowDown'); assert.equal(moved(before, table.state).length, 1);
});

test('a pointer takes over from the keys, and the keys from a pointer', async t => {
  const {table, press, canvas, at, clear, record, outlined, said} = await played(t); press('ArrowRight'); press(' '); press('ArrowDown', {shiftKey: true});
  const first = table.state, index = clear(), [x, y] = at(index); canvas.fire('pointerdown', x, y);
  assert.deepEqual(record('first').state.pieces, first.pieces, 'put down where it was, first'); canvas.fire('pointermove', x + 30, y); canvas.fire('pointerup', x + 30, y);
  assert.deepEqual(moved(first, table.state), [index]); assert.equal(outlined(), false, 'a mouse needs no outline'); said();
  const before = table.state; press(' '); assert.equal(outlined(), true); press('ArrowDown'); press(' '); assert.deepEqual(moved(before, table.state), [index], 'the piece last touched is the one chosen');
  // While the mouse is holding, R turns what it holds and nothing else happens.
  const now = table.state, [u, v] = at(index); canvas.fire('pointerdown', u, v); for (const name of ['ArrowDown', ' ', 'Enter', '+', '0']) press(name); assert.equal(table.state, now); press('r'); assert.equal(table.state.pieces[index].turn, (now.pieces[index].turn + 1) % 4);
  canvas.fire('pointermove', u + 20, v); canvas.fire('pointerup', u + 20, v); assert.deepEqual(moved(now, table.state), [index]);
});
test('the first arrow chooses near the middle of what is seen, also when what was last touched has gone out of sight', async t => {
  const view = {x: 30000, y: 20000, scale: 2.5}, {table, press, canvas, at, said} = await played(t, {state: tipOut(9), view}); press('ArrowRight'); assert.match(said().at(-1), /upper left/);
  const near = (x, y) => table.state.pieces.reduce((best, p, i, all) => Math.hypot(p.x - x, p.y - y) < Math.hypot(all[best].x - x, all[best].y - y) ? i : best, 0);
  canvas.fire('pointerdown', ...at(near(30000, 20000))); canvas.fire('pointerup', ...at(near(30000, 20000))); for (let n = 0; n < 9; n++) canvas.fire('wheel', 720, 420, {deltaY: 240});
  for (let n = 0; n < 40; n++) canvas.fire('wheel', 1439, 839, {deltaY: -240}); const {x, y} = table.view, gone = at(near(30000, 20000)); assert.ok(gone[0] < 0, `${gone}`); said(); press('ArrowUp'); assert.deepEqual(said(), [describePiece(table.state, near(x, y))]);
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
  const strokes = (state, chosen, more = {}) => { const ctx = context(), out = []; let drawn = 0; const real = ctx.drawImage; ctx.drawImage = () => { drawn++; }; ctx.arc = () => out.push(['ring', drawn]); ctx.stroke = path => { if (path) out.push([ctx.strokeStyle, drawn]); }; drawTable(ctx, {state, sprites, view, screen: LAPTOP, chosen, ...more}); return {out, drawn, real}; };
  const state = laid(3, (i, p) => i === 50 ? {x: 50000, y: 33000, turn: 0} : i === 51 ? {x: 53000, y: 33000, turn: 0, group: 50} : p); state.order = [50, 51, ...state.order.filter(i => i !== 50 && i !== 51)];
  assert.equal(strokes(state, null).out.length, 0); const two = strokes(state, {index: 51, hidden: false}); assert.equal(two.out.length, 2 * 6, 'three free sides each, dark and then light'); assert.ok(two.out[0][0] !== two.out.at(-1)[0]); assert.ok(two.out.at(-1)[1] < two.drawn - 100, 'the rest is drawn over it');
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
const drawn = (canvas, wait, ms) => { const places = []; let at = null; canvas.context.translate = (x, y) => { at = `${x.toFixed(2)},${y.toFixed(2)}`; }; canvas.context.rotate = angle => { at += `,${angle.toFixed(3)}`; }; for (let n = 0; n < ms; n += 20) { at = null; wait(20); if (at && places.at(-1) !== at) places.push(at); } return places; };
test('with reduced motion a step, a lift and a turn by key are drawn once, where they end', async t => {
  for (const reducedMotion of [false, true]) {
    const {press, key, wait, canvas} = await played(t, {reducedMotion}); press('ArrowRight');
    for (const [name, what] of [[' ', 'lift'], ['ArrowRight', 'step'], ['r', 'turn'], [' ', 'put down']]) { key(name); const places = drawn(canvas, wait, 400); if (reducedMotion) assert.ok(places.length <= 1, `${what}: ${places.length}`); else assert.ok(places.length > 2, `${what} moves otherwise: ${places.length}`); }
    t.mock.restoreAll(); t.mock.timers.reset();
  }
});
test('switched on at the table, whatever is moving is where it was going', async t => {
  const {table, press, key, wait, canvas} = await played(t, {reducedMotion: false, size: PHONE}); press('+'); press('+'); press('ArrowRight');
  for (const [name, what] of [['0', 'the view'], [' ', 'a lift'], ['ArrowRight', 'a step'], ['r', 'a turn'], [' ', 'putting down']]) { key(name); wait(20); table.reducedMotion = true; const places = drawn(canvas, wait, 400); assert.ok(places.length <= 1, `${what}: ${places.length}`); table.reducedMotion = false; }
  assert.deepEqual(table.view, wholeTable(PHONE));
  let ended = 0; table.root.getAnimations = () => [{finish() { ended++; }}]; table.reducedMotion = true; assert.equal(ended, 1, 'a lid on its way too'); assert.equal(table.boxes.reducedMotion, true);
});
