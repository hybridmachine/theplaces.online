import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLS, PIECE, TABLE, isComplete, pack, tipOut } from '../shared/jigsaw.js';
import { pictureUrl } from '../shared/lakeside-puzzles.js';
import { JIGSAW_KEY } from '../public/space/jigsaw/memory.js';
import { PHONE_PIECE, fitScale, firstView } from '../public/space/jigsaw/table-view.js';
import { boxState } from '../public/space/jigsaw/index.js';
import { LAPTOP, page, picture, store } from './jigsaw-page.js';

const SHUT = "This box won't open just now.", ASK = 'Tip these pieces back in the box?', PHONE = {width: 390, height: 844}, SIDEWAYS = {width: 844, height: 390};
const THREE = [{id: 'first', title: 'First', seed: 1041}, {id: 'second', title: 'Second', seed: 2087}, {id: 'third', title: 'Third', seed: 3119}];
const whole = () => ({order: tipOut(1).order, pieces: Array.from({length: 200}, (_, i) => ({x: 31500 + i % COLS * PIECE[0], y: 17800 + Math.floor(i / COLS) * PIECE[1], turn: 0, group: 0}))});
const saved = (id, state, done = null, rev = 1) => ({[`${JIGSAW_KEY}:${id}`]: JSON.stringify(pack(id, state, {rev, view: null, done}))});
const leftOut = id => ({[JIGSAW_KEY]: JSON.stringify({version: 1, open: id})});
const settled = () => new Promise(done => setTimeout(done, 2));

// The page, with what someone could see and press at the moment.
function visit(options) {
  const it = page(options), {all, document, table} = it;
  const buttons = () => all(n => n.tag === 'button' && n.reachable).map(n => n.attributes['aria-label'] ?? n.textContent);
  const press = async label => {
    const button = all(n => n.tag === 'button' && n.reachable && (n.attributes['aria-label'] ?? n.textContent).startsWith(label))[0];
    assert.ok(button, `${label} is not among ${buttons().join(' / ')}`);
    button.fire('pointerdown', 0, 0); button.focus(); button.click(); await settled();
  };
  const focus = () => document.activeElement?.attributes['aria-label'] ?? document.activeElement?.textContent;
  const question = () => all(n => n.tag === 'h3' && n.reachable).map(n => n.textContent)[0];
  const said = () => all(n => n.attributes.role === 'status' && n.reachable).map(n => n.textContent).filter(Boolean).join();
  const pictures = () => all(n => n.tag === 'img').length;
  const nudge = (dx = 30, dy = 12) => { const index = it.clear(), [x, y] = it.at(index); it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + dx, y + dy); it.canvas.fire('pointerup', x + dx, y + dy); };
  return {...it, table, buttons, press, focus, question, said, pictures, nudge};
}

test('a box is closed, started or finished', () => {
  assert.equal(boxState(null), 'closed');
  assert.equal(boxState({state: tipOut(3), done: null}), 'started');
  assert.equal(boxState({state: whole(), done: 5}), 'finished');
  assert.equal(boxState({state: whole(), done: null}), 'finished');
  assert.equal(boxState({state: tipOut(4), done: 5}), 'started', 'begun again, though its frame is still on the wall');
});

// ——— Arriving ———

test('arriving opens the puzzle that was left out, or shows the boxes', async () => {
  const fresh = visit();
  assert.equal(await fresh.table.begin(), true);
  assert.equal(fresh.root.hidden, false); assert.equal(fresh.table.state, null); assert.equal(fresh.memory.open, null);
  assert.deepEqual(fresh.buttons(), ['First. Still in its box.', 'Second. Still in its box.', 'Step back']);
  assert.equal(fresh.focus(), 'First. Still in its box.'); assert.equal(fresh.said(), 'Pick up a box to look at it.');
  assert.equal(fresh.storage.getItem(`${JIGSAW_KEY}:first`), null, 'looking at boxes opens none');

  const state = tipOut(9), back = visit({storage: store({...saved('second', state), ...leftOut('second')})});
  assert.equal(await back.table.begin(), true);
  assert.equal(back.table.puzzle.id, 'second'); assert.deepEqual(back.table.state, state);
  assert.deepEqual(back.buttons(), ['Look at the lid: Second', 'Step back', 'Choose another box', 'Look at the lid', 'Zoom out', 'Zoom in', 'Whole table']);

  const gone = visit({storage: store(leftOut('second')), puzzles: [THREE[0], {...THREE[1], ready: false}]});
  await gone.table.begin();
  assert.deepEqual(gone.buttons(), ['First. Still in its box.', 'Step back'], 'a picture that is not ready has no box');
  await assert.rejects(gone.table.open('second'));
});

test('a puzzle left out whose picture fails shows the boxes, and stays the one left out', async () => {
  let broken = true;
  const it = visit({storage: store({...saved('first', tipOut(9)), ...leftOut('first')}), loadImage: async url => { if (broken && url === pictureUrl('first')) throw new Error('404'); return picture; }});
  assert.equal(await it.table.begin(), true);
  assert.equal(it.said(), SHUT); assert.equal(it.table.state, null); assert.equal(it.memory.open, 'first');
  assert.equal(it.buttons()[0], 'First. Just as you left it.');
  await it.press('Second'); assert.equal(it.said(), '', 'read by now'); assert.equal(it.table.back(), true); assert.equal(it.said(), 'Pick up a box to look at it.');
  broken = true; it.table.close(); await it.table.begin(); assert.equal(it.said(), SHUT); assert.equal(it.table.back(), false); assert.equal(it.said(), 'Pick up a box to look at it.', 'Escape counts too');
  broken = false; it.table.close(); await it.table.begin(); assert.deepEqual(it.table.state, tipOut(9));
});

test('leaving while the first picture is on its way opens nothing', async () => {
  let arrive; const it = visit({storage: store(leftOut('first')), loadImage: url => url === pictureUrl('first') ? new Promise(done => { arrive = done; }) : Promise.resolve(picture)});
  const begun = it.table.begin(); it.table.close(); arrive(picture);
  assert.equal(await begun, false); assert.equal(it.root.hidden, true); assert.equal(it.table.state, null);
});

// ——— Choosing ———

test('each lid offers what its box allows', async () => {
  const it = visit({puzzles: THREE, storage: store({...saved('second', tipOut(9)), ...saved('third', whole(), 77)})});
  await it.table.begin();
  assert.deepEqual(it.buttons(), ['First. Still in its box.', 'Second. Just as you left it.', 'Third. On the wall.', 'Step back']);
  for (const [box, answers, focus] of [['First', ['Open this box', 'Put it down'], 'Open this box'],
    ['Second', ['Carry on with this one', 'Start again', 'Put it down'], 'Carry on with this one'], ['Third', ['Start again', 'Put it down'], 'Put it down']]) {
    await it.press(box);
    assert.deepEqual(it.buttons(), answers, 'and nothing behind the lid can be pressed');
    assert.equal(it.focus(), focus); assert.deepEqual(it.all(n => n.tag === 'h2' && n.reachable).map(n => n.textContent), [box]);
    await it.press('Put it down');
    assert.ok(it.focus().startsWith(box), 'back to the box');
  }
  assert.equal(it.table.state, null);
  await it.press('Second'); await it.press('Carry on with this one'); assert.deepEqual(it.table.state, tipOut(9)); assert.ok(!it.cues.includes('tip'));
  await it.press('Choose another box'); await it.press('First'); await it.press('Open this box');
  assert.equal(it.table.puzzle.id, 'first'); assert.deepEqual(it.cues, ['tip']); assert.equal(it.memory.open, 'first');
});

test('going from A to B and back leaves A exactly as it was', async () => {
  const it = visit(); await it.table.begin(); await it.press('First'); await it.press('Open this box');
  it.nudge(); it.nudge(-20, 25); it.canvas.fire('wheel', 300, 300, {deltaY: -400});
  const {state, view} = it.table;
  await it.press('Choose another box');
  assert.equal(it.table.state, null); assert.equal(it.memory.open, null); assert.deepEqual(it.record('first').state, state);
  assert.equal(it.focus(), 'First. Just as you left it.');
  await it.press('Second'); await it.press('Open this box'); it.nudge();
  assert.notDeepEqual(it.table.state, state);
  await it.press('Choose another box'); await it.press('First'); await it.press('Carry on with this one');
  assert.deepEqual(it.table.state, state); assert.deepEqual(it.table.state.order, state.order); assert.deepEqual(it.table.view, view);
});

test('a piece still in the hand is put down before the boxes come out', async () => {
  const it = visit(); await it.table.open('first');
  const index = it.clear(), [x, y] = it.at(index); it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 40, y + 9);
  const there = it.table.state.pieces[index]; it.table.showBoxes();
  assert.deepEqual(it.record('first').state.pieces[index], there); assert.equal(it.record('first').state.order.at(-1), index);
});

test('switching works for the visit in a browser that keeps nothing', async () => {
  const it = visit({storage: null}); await it.table.open('first'); it.nudge(); const {state} = it.table;
  it.table.showBoxes(); assert.equal(it.buttons()[0], 'First. Just as you left it.');
  await it.table.open('second'); it.table.showBoxes(); await it.table.open('first'); assert.deepEqual(it.table.state, state);
});

test('a picture that fails leaves the box closed, and it can be tried again', async () => {
  let broken = true; const asked = [];
  const it = visit({loadImage: async url => { asked.push(url); if (broken && url === pictureUrl('first')) throw new Error('404'); return picture; }});
  await it.table.begin(); await it.press('First'); await it.press('Open this box');
  assert.equal(it.said(), SHUT); assert.equal(it.table.state, null); assert.equal(it.memory.open, null); assert.equal(it.storage.getItem(`${JIGSAW_KEY}:first`), null);
  assert.deepEqual(it.buttons(), ['Open this box', 'Put it down'], 'the lid is still in the hand');
  await it.press('Put it down'); assert.equal(it.buttons()[0], 'First. Still in its box.'); assert.notEqual(it.said(), SHUT);
  await it.press('First'); await it.press('Open this box'); assert.equal(it.said(), SHUT);
  broken = false; await it.press('Open this box');
  assert.equal(it.table.puzzle.id, 'first'); assert.notEqual(it.said(), SHUT);
  assert.equal(asked.filter(url => url === pictureUrl('first')).length, 3);
});

test('a box put down while its picture is on the way stays shut', async () => {
  let arrive; const it = visit({loadImage: url => url === pictureUrl('first') ? new Promise(done => { arrive = done; }) : Promise.resolve(picture)});
  await it.table.begin(); await it.press('First'); await it.press('Open this box'); await it.press('Put it down');
  arrive(picture); await settled();
  assert.equal(it.table.state, null); assert.equal(it.memory.open, null); assert.equal(it.buttons()[0], 'First. Still in its box.');
  await it.table.open('second'); const late = it.table.open('first'); it.table.showBoxes(); arrive(picture); assert.equal(await late, false); assert.equal(it.table.state, null);
});

test('the line about a box that will not open goes when the visitor does something else', async () => {
  const it = visit({loadImage: async url => { if (url === pictureUrl('second')) throw new Error('404'); return picture; }});
  await it.table.open('first'); await assert.rejects(it.table.open('second')); assert.equal(it.said(), SHUT);
  it.table.render(); assert.equal(it.said(), SHUT, 'not before');
  it.canvas.fire('pointerdown', 2, 2); it.canvas.fire('pointerup', 2, 2);
  assert.equal(it.said(), '');
});

// ——— Closing ———

test('back closes the question, then the lid, then puts down a held piece, then has nothing to do', async () => {
  const it = visit(); await it.table.open('first'); const {state} = it.table;
  await it.press('Look at the lid'); assert.deepEqual(it.buttons(), ['Put it down', 'Start again']); assert.equal(it.focus(), 'Put it down');
  await it.press('Start again'); assert.equal(it.question(), ASK); assert.equal(it.focus(), 'Leave them as they are');
  assert.equal(it.table.back(), true); assert.equal(it.question(), undefined); assert.deepEqual(it.buttons(), ['Put it down', 'Start again']); assert.equal(it.focus(), 'Start again');
  assert.equal(it.table.back(), true); assert.ok(it.buttons().includes('Step back')); assert.equal(it.focus(), 'Look at the lid: First', 'where it was opened from');
  assert.equal(it.table.state, state);
  const index = it.clear(), [x, y] = it.at(index); it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 40, y);
  const there = it.table.state.pieces[index]; assert.equal(it.table.back(), true);
  it.canvas.fire('pointermove', x + 90, y); assert.deepEqual(it.table.state.pieces[index], there); assert.deepEqual(it.record('first').state.pieces[index], there);
  assert.equal(it.table.back(), false); assert.equal(it.root.hidden, false);
  it.table.showBoxes(); await it.press('First'); assert.equal(it.table.back(), true); assert.equal(it.table.back(), false);
});

test('picking up the lid puts down whatever was held', async () => {
  const it = visit(); await it.table.open('first'); const index = it.clear(), [x, y] = it.at(index);
  it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 40, y); const there = it.table.state.pieces[index];
  it.table.lookAtLid(); it.canvas.fire('pointermove', x + 90, y);
  assert.deepEqual(it.record('first').state.pieces[index], there); assert.deepEqual(it.table.state.pieces[index], there);
});

// ——— Starting again ———

test('an unfinished puzzle is only tipped back once that is confirmed', async () => {
  for (const from of ['table', 'boxes']) {
    const state = tipOut(9), it = visit({storage: store(saved('first', state, 77))}), text = it.storage.getItem(`${JIGSAW_KEY}:first`);
    if (from === 'table') await it.table.open('first'); else await it.table.begin();
    it.table.startAgain('first'); await settled();
    assert.equal(it.question(), ASK); assert.deepEqual(it.buttons(), ['Tip them back in', 'Leave them as they are']);
    assert.equal(it.storage.getItem(`${JIGSAW_KEY}:first`), text);
    await it.press('Leave them as they are'); assert.equal(it.storage.getItem(`${JIGSAW_KEY}:first`), text); if (from === 'table') assert.deepEqual(it.table.state, state);
    await it.press('Start again'); await it.press('Tip them back in');
    assert.equal(it.table.puzzle.id, 'first'); const first = it.table.state; assert.notDeepEqual(first, state);
    assert.deepEqual(it.record('first').state, first, 'saved at once'); assert.equal(it.record('first').done, 77, 'the frame stays'); assert.deepEqual(it.table.view, firstView(LAPTOP));
    assert.ok(it.cues.includes('tip')); assert.equal(it.table.back(), false, 'no lid left up');
    it.table.startAgain('first'); await it.press('Tip them back in'); assert.notDeepEqual(it.table.state.pieces, first.pieces, 'a new tipping out every time');
  }
});

test('a finished puzzle starts again without a question', async () => {
  const it = visit({storage: store(saved('first', whole(), 77))}); await it.table.begin();
  await it.press('First'); await it.press('Start again');
  assert.equal(it.question(), undefined); assert.equal(it.table.puzzle.id, 'first'); assert.equal(isComplete(it.table.state), false); assert.equal(it.record('first').done, 77);
  it.table.showBoxes(); assert.equal(it.buttons()[0], 'First. Just as you left it.');
});

test('nothing is tipped back if the picture fails, or if another tab has gone further', async () => {
  const state = tipOut(9), broken = visit({storage: store(saved('first', state)), loadImage: async url => { if (url === pictureUrl('first')) throw new Error('404'); return picture; }});
  await broken.table.begin(); await broken.press('First'); await broken.press('Start again'); await broken.press('Tip them back in');
  assert.equal(broken.said(), SHUT); assert.deepEqual(broken.record('first').state, state);
  for (const from of ['table', 'boxes']) {
    const theirs = tipOut(50), it = visit({storage: store(saved('first', state))});
    if (from === 'table') await it.table.open('first'); else await it.table.begin();
    it.table.startAgain('first'); const [[key, text]] = Object.entries(saved('first', theirs, null, 8)); it.storage.setItem(key, text);
    await it.press('Tip them back in');
    assert.deepEqual(it.table.state, theirs, from); assert.deepEqual(it.record('first').state, theirs);
  }
});

test('changing your mind while the picture is on its way tips nothing back', async () => {
  const state = tipOut(9);
  for (const answers of [['Tip them back in', 'Leave them as they are'], ['Tip them back in', null], ['Leave them as they are', 'Carry on with this one', 'Start again']]) {
    let arrive; const it = visit({storage: store(saved('first', state)), loadImage: url => url === pictureUrl('first') ? new Promise(done => { arrive = done; }) : Promise.resolve(picture)});
    await it.table.begin(); await it.press('First'); await it.press('Start again');
    for (const answer of answers) if (answer) await it.press(answer); else it.table.back();
    const showing = it.buttons(); arrive(picture); await settled();
    assert.equal(it.table.state, null); assert.deepEqual(it.record('first').state, state); assert.deepEqual(it.buttons(), showing, 'and the lid is still up');
    assert.equal(it.table.boxes.sheet.attributes['aria-busy'], 'false');
  }
});

// ——— Pictures ———

test('small pictures are asked for only when a box or the resting lid needs one', async () => {
  const asked = [], loadImage = async url => { if (url.includes('puzzles')) asked.push(url); return picture; };
  for (const size of [PHONE, SIDEWAYS]) {
    asked.length = 0; const it = visit({size, loadImage}); await it.table.open('first');
    assert.deepEqual(it.buttons().filter(b => b.startsWith('Look at')), ['Look at the lid'], 'no room for a lid on a phone');
    await it.press('Look at the lid'); assert.deepEqual(asked, [pictureUrl('first')], 'the big picture is already here'); assert.equal(it.pictures(), 1);
    assert.equal(it.table.back(), true); assert.equal(it.focus(), 'Look at the lid');
    it.root.size = LAPTOP; it.table.resize(); await settled(); assert.deepEqual(asked, [pictureUrl('first'), pictureUrl('first', true)]);
    assert.ok(it.buttons().includes('Look at the lid: First'));
  }
  asked.length = 0; const it = visit({loadImage}); await it.table.begin(); await settled();
  assert.deepEqual(asked, [pictureUrl('first', true), pictureUrl('second', true)]);
  await it.press('First'); it.table.back(); it.table.close(); await it.table.begin(); assert.equal(asked.length, 2, 'once each');
});

test('a box is there before its picture, and goes without one that fails', async () => {
  const waiting = {}, asks = {second: 0}; let tries = 0;
  const it = visit({loadImage: url => url === pictureUrl('first', true) ? (tries++, Promise.reject(new Error('404'))) : url === pictureUrl('second', true) ? (asks.second++, new Promise(done => { waiting.second = done; })) : Promise.resolve(picture)});
  await it.table.begin(); await settled();
  assert.equal(it.pictures(), 0); assert.deepEqual(it.buttons().slice(0, 2), ['First. Still in its box.', 'Second. Still in its box.']);
  assert.deepEqual(it.all(n => n.className === 'puzzle-name' && n.reachable).map(n => n.children[0].textContent), ['First', 'Second']);
  await it.press('Second'); assert.equal(asks.second, 1, 'not again while it is on its way'); waiting.second(picture); await settled(); assert.equal(it.pictures(), 2, 'on the box and on the lid'); it.table.back();
  await it.press('First'); await it.press('Open this box'); assert.equal(it.table.puzzle.id, 'first', 'the puzzle itself is unaffected');
  assert.ok(tries >= 2, 'and it is asked for again');
});

// ——— Sizes and sheets ———

test('a table opened before it has a size chooses its first view when it gets one', async () => {
  const it = visit({size: {width: 0, height: 0}}); await it.table.open('first'); it.table.render();
  assert.equal(it.table.view, null); it.canvas.fire('wheel', 5, 5, {deltaY: -100}); it.canvas.fire('pointerdown', 5, 5); it.canvas.fire('pointerup', 5, 5);
  it.root.size = LAPTOP; it.table.render(); assert.deepEqual(it.table.view, firstView(LAPTOP)); assert.equal(it.table.view.scale, fitScale(LAPTOP));
  const phone = visit({size: {width: 0, height: 0}}); await phone.table.open('first'); phone.root.size = PHONE; phone.table.resize(); assert.equal(phone.table.view.scale * PIECE[0] / 100, PHONE_PIECE);
  // A view that was saved is neither lost nor replaced on the way.
  const view = {x: 30000, y: 20000, scale: 2.2}, storage = store({[`${JIGSAW_KEY}:first`]: JSON.stringify(pack('first', tipOut(9), {rev: 1, view, done: null}))});
  const back = visit({size: {width: 0, height: 0}, storage}); await back.table.open('first'); back.table.close(); assert.deepEqual(back.record('first').view, view);
  await back.table.open('first'); back.root.size = LAPTOP; back.table.render(); assert.deepEqual(back.table.view, view);
  const boxes = visit({size: {width: 0, height: 0}}); await boxes.table.begin(); boxes.table.render(); boxes.root.size = PHONE; boxes.table.render(); assert.equal(boxes.canvas.width, PHONE.width);
});

test('the boxes lie on bare wood, drawn again if it is wiped', async () => {
  const it = visit(); await it.table.begin(); await settled(); it.table.render();
  assert.equal(it.canvas.width, LAPTOP.width); assert.equal(it.canvas.context.draws, 0, 'no pieces');
  const {length} = it.made; it.table.render(); it.canvas.fire('contextlost', 0, 0); it.table.render(); assert.equal(it.made.filter(c => c.width).length, 3, 'canvas, new wood and the probe');
  assert.ok(it.made.length > length);
  // Coming back before the wood has loaded, or without it, is not a fault.
  const plain = visit({loadImage: async url => { if (url.includes('wood')) throw new Error('404'); return picture; }}); await plain.table.begin(); await settled();
  plain.document.dispatchEvent(new Event('visibilitychange')); plain.table.render(); for (let i = 0; i < 30; i++) plain.table.render(); assert.equal(plain.left.length, 0);
});

test('failing to repaint never holds more than one set of sheets', async t => {
  let now = 1000; t.mock.method(performance, 'now', () => now);
  const it = visit(); await it.table.open('first'); await settled(); it.table.render();
  const large = () => it.made.filter(c => c !== it.canvas && c.width * c.height > 100000), {length} = large(); assert.ok(length >= 5);
  const make = it.document.createElement; it.document.createElement = tag => { const node = make(tag); node.wiped = true; return node; };
  it.canvas.fire('contextlost', 0, 0);
  const held = [], before = it.made.length; for (let i = 0; i < 6; i++) { it.table.render(); held.push(large().length); now += 250; }
  assert.ok(it.made.length > before + 6 * length, 'it did try'); assert.ok(Math.max(...held) <= length, held.join());
});

test('switching puzzles frees the last one', async () => {
  const it = visit(); await it.table.open('first'); await settled(); it.table.render(); const sheets = it.made.filter(c => c !== it.canvas && c.context?.draws);
  await it.table.open('second'); assert.ok(sheets.filter(c => !c.width).length >= 5);
  it.table.showBoxes(); assert.equal(it.made.filter(c => c !== it.canvas && c.width * c.height > 100000).length, 1, 'only the wood is left');
});
