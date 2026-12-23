import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLS, CUT, PIECE, TABLE, isComplete, pack, tipOut } from '../shared/jigsaw.js';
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
const settled = async () => { for (let i = 0; i < 3; i++) await new Promise(done => setImmediate(done)); };

// The page, with what someone could see and press at the moment. They take a second over each press, unless told otherwise.
// Every button has a place of its own, 100px from any other, unless a press is said to land at [x, y].
// Time passes only as a test says, however slow the machine.
let ahead = 1000;
performance.now = () => ahead;
function visit(options) {
  const it = page(options), {all, document, table} = it;
  const buttons = () => all(n => n.tag === 'button' && n.reachable).map(n => n.attributes['aria-label'] ?? n.textContent);
  const places = new Map(), place = button => { if (!places.has(button)) places.set(button, [100 * places.size, 0]); return places.get(button); };
  const press = async (label, after = 1000, held = 0, beside = false, spot) => {
    ahead += after;
    const button = all(n => n.tag === 'button' && n.reachable && (n.attributes['aria-label'] ?? n.textContent).startsWith(label))[0];
    assert.ok(button, `${label} is not among ${buttons().join(' / ')}`);
    document.elementFromPoint = () => beside ? it.root : button; const [x, y] = spot ?? place(button);
    button.fire('pointerdown', x, y, {at: performance.now()}); button.focus(); ahead += held; button.fire('pointerup', x, y, {at: performance.now()}); button.click(1); await settled();
  };
  const focus = () => document.activeElement?.attributes['aria-label'] ?? document.activeElement?.textContent;
  const question = () => all(n => n.tag === 'h3' && n.reachable).map(n => n.textContent)[0];
  const said = () => all(n => ['puzzle-line', 'puzzle-said'].includes(n.className) && n.reachable).map(n => n.textContent).filter(Boolean).join();
  const pictures = () => all(n => n.tag === 'img').length;
  const nudge = (dx = 30, dy = 12) => { const index = it.clear(), [x, y] = it.at(index); it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + dx, y + dy); it.canvas.fire('pointerup', x + dx, y + dy); };
  // Enter as a browser gives it: the key goes to whatever has focus, and unless that is stopped it presses the button.
  const enter = (repeat = false) => {
    if (!repeat) ahead += 1000;
    const target = document.activeElement, event = Object.assign(new Event('keydown', {cancelable: true}), {key: 'Enter', repeat});
    Object.defineProperty(event, 'target', {value: target});
    document.dispatchEvent(event);
    for (let node = target; node; node = node.parentNode) node.dispatchEvent(event);
    if (!event.defaultPrevented && target.tag === 'button') target.click();
    return event.defaultPrevented;
  };
  return {...it, table, buttons, press, focus, question, said, pictures, nudge, enter};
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
    ['Second', ['Carry on with this one', 'Put it down', 'Start again'], 'Carry on with this one'], ['Third', ['Put it down', 'Start again'], 'Put it down']]) {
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

// Another window works on the same puzzle while its lid is up in this one.
test('Start again goes by how the puzzle is now, and does nothing but show it if that is not what the lid says', async () => {
  const key = `${JIGSAW_KEY}:first`, half = tipOut(9), lid = {started: ['Carry on with this one', 'Put it down', 'Start again'], finished: ['Put it down', 'Start again'], closed: ['Open this box', 'Put it down']};
  const states = {started: saved('first', half, 77, 5)[key], finished: saved('first', whole(), 77, 6)[key], closed: null}, spot = [640, 700];
  for (const [was, now] of [['started', 'finished'], ['finished', 'started'], ['started', 'closed'], ['finished', 'closed']]) for (const detail of ['pointer', 'key']) {
    const it = visit({storage: store({[key]: states[was]})}), change = text => text ? it.storage.setItem(key, text) : it.storage.removeItem(key);
    await it.table.begin(); await it.press('First'); assert.deepEqual(it.buttons(), lid[was]); change(states[now]);
    const again = () => detail === 'key' ? (ahead += 1000, it.button('Start again').click()) : it.press('Start again', 1000, 0, false, spot);
    await again(); await settled();
    const what = `${was} here, ${now} there, by ${detail}`;
    assert.ok(it.storage.getItem(key) === states[now], what); assert.equal(it.table.puzzle, null, what); assert.equal(it.question(), undefined, what);
    assert.deepEqual(it.buttons(), lid[now], what); assert.equal(it.table.boxes.raised, 'first'); assert.equal(it.focus(), lid[now][0], what);
    it.table.boxes.back(); assert.equal(it.buttons()[0], `First. ${{started: 'Just as you left it', finished: 'On the wall', closed: 'Still in its box'}[now]}.`, 'and so does the box');
    if (now === 'finished' && detail === 'pointer') {   // the rule for a finished one holds from here on, in the place just pressed
      await it.press('First', 1600, 0, false, spot); await it.press('Start again', 700, 0, false, spot); assert.ok(it.storage.getItem(key) === states.finished);
    }
  }
});

test('a press of Start again finds out how the puzzle is once, and everything about it goes by that', async () => {
  const key = `${JIGSAW_KEY}:first`, it = visit({storage: store(saved('first', tipOut(9), 77, 5))}), {on} = it.table.boxes, asked = [], answers = [];
  await it.table.open('first'); it.table.lookAtLid(); on.again = (...args) => answers.push(args); on.now = id => { asked.push(id); return 'finished'; };
  // The lid of the puzzle on the table does not say how that is. If it turns out to be finished, a run of presses in one place still tips nothing out.
  const spot = [640, 700]; ahead += 3000;
  it.canvas.fire('pointerdown', ...spot, {at: performance.now()}); it.canvas.fire('pointerup', ...spot, {at: performance.now()});
  await it.press('Start again', 500, 0, false, spot); assert.deepEqual(answers, [], 'too soon'); assert.deepEqual(asked, ['first']);
  await it.press('Start again', 3000, 0, false, spot); assert.deepEqual(asked, ['first', 'first'], 'once for each press'); assert.deepEqual(answers, [['first', 'finished']], 'and is passed on, not looked up again');
  assert.ok(it.storage.getItem(key));
});

test('changing your mind while the picture is on its way tips nothing back', async () => {
  const state = tipOut(9);
  for (const answers of [['Tip them back in', 'Leave them as they are'], ['Tip them back in', null], ['Leave them as they are', 'Carry on with this one', 'Start again']]) {
    let arrive; const it = visit({storage: store(saved('first', state)), loadImage: url => url === pictureUrl('first') ? new Promise(done => { arrive = done; }) : Promise.resolve(picture)});
    await it.table.begin(); await it.press('First'); await it.press('Start again');
    for (const answer of answers) if (answer) await it.press(answer); else it.table.back();
    const showing = it.buttons(); arrive(picture); await settled();
    assert.equal(it.table.state, null); assert.deepEqual(it.record('first').state, state); assert.deepEqual(it.buttons(), showing, 'and the lid is still up');
    assert.doesNotMatch(it.table.boxes.sheet.className, /waiting/);
  }
});

// ——— Waiting, and keys held down ———

const OPENING = 'Opening the box…';
// Full pictures wait to be let through; everything else is there at once.
function slow() {
  const waiting = [], full = [pictureUrl('first'), pictureUrl('second')];
  return {waiting, loadImage: url => full.includes(url) ? new Promise((yes, no) => { waiting.push({yes: () => yes(picture), no: () => no(new Error('404'))}); }) : Promise.resolve(picture)};
}

test('a picture that takes a while is mentioned beside the lid, however it was asked for', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  for (const [states, answers] of [[{}, ['Open this box']], [saved('first', tipOut(9)), ['Carry on with this one']], [saved('first', tipOut(9)), ['Start again', 'Tip them back in']], [saved('first', whole(), 7), ['Start again']]]) {
    const {waiting, loadImage} = slow(), it = visit({loadImage, storage: store(states)});
    await it.table.begin(); await it.press('First'); for (const answer of answers) await it.press(answer);
    t.mock.timers.tick(399); assert.equal(it.said(), '', 'nothing for a picture that is soon there');
    t.mock.timers.tick(1); assert.equal(it.said(), OPENING);
    // An impatient second press does not make it start waiting afresh.
    await it.press(answers.at(-1)); assert.equal(it.said(), OPENING);
    waiting.forEach(w => w.yes()); await settled();
    assert.equal(it.table.puzzle.id, 'first'); assert.match(it.said(), /^Drag a piece/); it.table.lookAtLid(); assert.equal(it.said(), '');
  }
});

test('the wait ends on a failure or a change of mind, and never outlasts the picture', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const {waiting, loadImage} = slow(), it = visit({loadImage, storage: store(saved('first', tipOut(9)))});
  await it.table.begin(); await it.press('First'); await it.press('Carry on'); t.mock.timers.tick(400); waiting.pop().no(); await settled(); assert.equal(it.said(), SHUT);
  await it.press('Carry on'); assert.equal(it.said(), ''); waiting.pop().no(); await settled(); assert.equal(it.said(), SHUT); t.mock.timers.tick(1000); assert.equal(it.said(), SHUT, 'not written over later'); it.enter(true); assert.equal(it.said(), SHUT, 'nor cleared by the key that was held');
  await it.press('Start again'); await it.press('Tip them back in'); t.mock.timers.tick(400); assert.equal(it.said(), OPENING);
  await it.press('Leave them as they are'); assert.equal(it.said(), ''); t.mock.timers.tick(1000); assert.equal(it.said(), '');
  await it.press('Carry on'); t.mock.timers.tick(400); await it.press('Start again'); assert.equal(it.said(), ''); it.table.back();
  await it.press('Carry on'); await it.press('Put it down'); t.mock.timers.tick(1000); assert.equal(it.said(), 'Pick up a box to look at it.');
  await it.press('Second'); assert.equal(it.said(), '');
  await it.press('Open this box'); waiting.pop().yes(); await settled(); t.mock.timers.tick(1000); assert.match(it.said(), /^Drag a piece/);
});

test('pressing again does not put off the words, and a quick failure is not written over', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const {waiting, loadImage} = slow(), it = visit({loadImage}); await it.table.begin();
  await it.press('First'); await it.press('Open this box'); assert.equal(waiting.length, 1);
  waiting.pop().no(); await settled(); assert.equal(it.said(), SHUT); t.mock.timers.tick(1000); assert.equal(it.said(), SHUT);
  // A screen reader presses without a pointer or a key. What was said last time still goes.
  it.button('Open this box').click(); assert.equal(it.said(), '');
  t.mock.timers.tick(300); await it.press('Open this box'); t.mock.timers.tick(100); assert.equal(it.said(), OPENING);
  await it.press('Put it down'); await it.press('First'); await it.press('Open this box'); await it.press('Open this box');
  waiting.forEach(w => w.yes()); await settled(); t.mock.timers.tick(1000); assert.match(it.said(), /^Drag a piece/);
});

test('whoever calls begin is told of the same wait, and always of its end', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  for (const [end, result] of [[({waiting}) => waiting[0].yes(), true], [({waiting}) => waiting[0].no(), true], [({waiting, it}) => { it.table.close(); assert.equal(it.told.length, 2, 'at once'); waiting[0].yes(); }, false]]) {
    const {waiting, loadImage} = slow(), it = visit({loadImage, storage: store({...saved('first', tipOut(9)), ...leftOut('first')})}), told = it.told = [];
    const begun = it.table.begin({waiting: text => told.push(text)}); await settled();
    assert.equal(it.root.hidden, true); assert.deepEqual(told, []); t.mock.timers.tick(400); assert.deepEqual(told, [OPENING]);
    end({waiting, it}); assert.equal(await begun, result); assert.deepEqual(told, [OPENING, '']);
    t.mock.timers.tick(1000); assert.deepEqual(told, [OPENING, '']);
  }
  const quick = visit({storage: store(leftOut('first'))}), told = []; await quick.table.begin({waiting: text => told.push(text)}); t.mock.timers.tick(1000); assert.deepEqual(told, []);
});

test('the second tap of a double tap on Start again does not answer the question', async () => {
  const it = visit({storage: store(saved('first', tipOut(9)))}); await it.table.begin(); const kept = it.storage.getItem(`${JIGSAW_KEY}:first`);
  await it.press('First'); await it.press('Start again');
  for (const answer of ['Tip them back in', 'Leave them as they are']) { await it.press(answer, 100); assert.equal(it.question(), ASK); assert.equal(it.table.puzzle, null); }
  assert.equal(it.storage.getItem(`${JIGSAW_KEY}:first`), kept);
  await it.press('Tip them back in'); assert.equal(it.table.puzzle.id, 'first');
});

test('a press that began before the pause was over does not count, however late it ends', async () => {
  const it = visit({storage: store({...saved('first', whole(), 7), ...saved('second', tipOut(9))})}); await it.table.begin();
  const kept = () => ['first', 'second'].map(id => it.storage.getItem(`${JIGSAW_KEY}:${id}`)).join(), before = kept();
  // A lid just picked up. A finished puzzle would be tipped out with no question.
  await it.press('First'); await it.press('Start again', 250, 5000); assert.equal(it.table.boxes.raised, 'first'); assert.equal(kept(), before);
  await it.press('Put it down', 0); assert.equal(it.table.boxes.raised, null, 'the pause is over by the next press');
  // A question just asked.
  await it.press('Second'); await it.press('Start again'); await it.press('Tip them back in', 430, 5000); assert.equal(it.question(), ASK); assert.equal(it.table.puzzle, null); assert.equal(kept(), before);
  await it.press('Tip them back in', 1500); assert.equal(it.table.puzzle.id, 'second');
});

test('keys and screen readers have no press to go by, so the pause is judged when they arrive', async () => {
  const it = visit({storage: store({...saved('first', whole(), 7), ...saved('second', tipOut(9))})}); await it.table.begin();
  // The pointer that picked up the box says nothing about these.
  await it.press('First'); ahead += 300; it.button('Start again').click(); await settled(); assert.equal(it.table.puzzle, null);
  ahead += 300; it.button('Put it down').click(); assert.equal(it.table.boxes.raised, null);
  await it.press('Second'); await it.press('Start again'); ahead += 300; it.button('Tip them back in').click(); await settled(); assert.equal(it.question(), ASK);
  ahead += 300; it.button('Tip them back in').click(); await settled(); assert.equal(it.table.puzzle.id, 'second');
});

test('a pointer press from before never blocks a later answer for long', async () => {
  const it = visit(); await it.table.begin();
  await it.press('First'); ahead += 600; it.button('Put it down').click(); assert.equal(it.table.boxes.raised, null, 'a key, though a pointer picked the box up');
  // Some aids click as a pointer would, but with no press first. At worst the first such click is lost.
  await it.press('First'); ahead += 600; it.button('Put it down').click(1); it.button('Put it down').click(1); assert.equal(it.table.boxes.raised, null);
});

// ——— Pressing again in the same place ———

// Whatever the layout, a run of presses in one place never puts pieces back in the box. `press` waits and then lands at [x, y].
const HERE = [300, 300];
function guarded(options) {
  const it = visit({storage: store({...saved('first', whole(), 7), ...saved('second', tipOut(9))}), ...options});
  const kept = () => ['first', 'second'].map(id => it.storage.getItem(`${JIGSAW_KEY}:${id}`)).join();
  return {...it, kept, land: (label, after, spot = HERE, held = 40) => it.press(label, after, held, false, spot)};
}

test('a run of presses in one place never tips pieces out', async () => {
  for (const [box, last] of [['First', 'Start again'], ['Second', 'Tip them back in']]) for (const gap of [520, 700, 1100, 1400]) {
    const it = guarded(); await it.table.begin(); const before = it.kept();
    await it.land(box); if (box === 'Second') await it.land('Start again', gap);
    for (let i = 0; i < 12; i++) await it.land(last, gap, [HERE[0] + i % 3 * 15, HERE[1] - i % 2 * 20]);
    assert.equal(it.kept(), before, `${last}, ${gap} ms apart`); assert.equal(it.table.puzzle, null);
    assert.equal(it.said(), '', 'and nothing is said about it');
    // Each of those began the wait anew. After a rest the same place will do.
    await it.land(last, 1500); assert.ok(it.table.puzzle, `${last} after a rest`); assert.notEqual(it.kept(), before);
  }
});

test('the rest is counted from the end of the press before to the start of this one', async () => {
  const it = guarded(); await it.table.begin(); const before = it.kept();
  await it.land('First', 1000, HERE, 3000); await it.land('Start again', 1400, HERE, 5000); assert.equal(it.kept(), before, 'neither may be made up by holding on');
  await it.land('Start again', 1500); assert.equal(it.table.puzzle.id, 'first');
  // A press that has not ended has had no rest at all.
  const other = guarded(); await other.table.begin(); const kept = other.kept(); await other.land('First');
  ahead += 5000; other.canvas.fire('pointerdown', ...HERE, {at: performance.now(), pointerId: 2});
  await other.land('Start again', 5000); assert.equal(other.kept(), kept); await other.land('Start again', 1500); assert.equal(other.table.puzzle.id, 'first');
});

test('a press let go outside the table is over then, and the listening ends with the table', async t => {
  const listens = [], {addEventListener} = EventTarget.prototype;
  t.mock.method(EventTarget.prototype, 'addEventListener', function (type, listener, options) { listens.push({on: this, type, signal: options?.signal}); return addEventListener.call(this, type, listener, options); });
  for (const type of ['pointerup', 'pointercancel']) {
    const it = guarded(), before = it.kept(), window = it.document.defaultView; await it.table.begin(); await it.land('First');
    const down = () => { ahead += 2000; it.document.elementFromPoint = () => it.root; it.canvas.fire('pointerdown', ...HERE, {at: performance.now()}); };
    const release = (pointerId = 1) => window.dispatchEvent(Object.defineProperty(Object.assign(new Event(type), {pointerId}), 'timeStamp', {value: performance.now()}));
    down(); release(2); await it.land('Start again', 5000); assert.equal(it.kept(), before, 'another finger lifted is not this one');
    down(); release(); await it.land('Start again', 400); assert.equal(it.kept(), before, 'too soon after it');
    down(); release(); await it.land('Start again', 1600); assert.equal(it.table.puzzle?.id, 'first', `${type}, long after it`);
    const outside = listens.filter(({on, type}) => on === window && /^pointer/.test(type)); assert.ok(outside.length);
    it.table.dispose(); assert.ok(outside.every(({signal}) => signal?.aborted), 'and nothing goes on listening');
  }
});

test('a press somewhere else follows the ordinary pause', async () => {
  for (const [dx, dy, counts] of [[45, 0, true], [0, -45, true], [32, 32, true], [44, 0, false], [30, 30, false]]) {
    const it = guarded(); await it.table.begin(); await it.land('First');
    await it.land('Start again', 520, [HERE[0] + dx, HERE[1] + dy]); assert.equal(!!it.table.puzzle, counts, `${dx}, ${dy}`);
  }
  const it = guarded(); await it.table.begin(); await it.land('Second'); await it.land('Start again', 520, [500, 300]); await it.land('Tip them back in', 520, HERE); assert.equal(it.table.puzzle.id, 'second', 'only the last place matters');
});

test('answers that put nothing back may be pressed in the same place', async () => {
  const it = guarded(); await it.table.begin();
  await it.land('Second'); await it.land('Start again', 520); assert.equal(it.question(), ASK, 'it only asks'); await it.land('Leave them as they are', 520); assert.equal(it.question(), undefined);
  await it.land('Put it down', 520); assert.equal(it.table.boxes.raised, null); await it.land('Second', 520); await it.land('Carry on with this one', 520); assert.equal(it.table.puzzle.id, 'second');
});

test('keys and screen readers are not held to the last place', async () => {
  const it = guarded(); await it.table.begin();
  await it.land('First'); ahead += 520; it.button('Start again').click(); await settled(); assert.equal(it.table.puzzle.id, 'first');
  it.table.showBoxes(); await it.land('Second'); await it.land('Start again', 520); ahead += 520; it.button('Tip them back in').click(); await settled(); assert.equal(it.table.puzzle.id, 'second');
});

test('what scrolls or turns under a finger does not make its place another', async () => {
  // The same button, scrolled away from the finger or to it: only where the finger is counts.
  const it = guarded(); await it.table.begin(); const before = it.kept();
  await it.land('First'); it.table.boxes.shelf.dispatchEvent(new Event('scroll')); await it.land('Start again', 700); assert.equal(it.kept(), before);
  await it.land('Start again', 700, [300, 500]); assert.equal(it.table.puzzle.id, 'first', 'pressed where it has gone');
  // Once the window has changed, places before and after cannot be compared.
  const turned = guarded(); await turned.table.begin(); await turned.land('First');
  turned.document.defaultView.dispatchEvent(new Event('resize')); await turned.land('Start again', 700, [40, 600]); assert.equal(turned.kept(), before);
  await turned.land('Start again', 700, [140, 600]); assert.equal(turned.table.puzzle.id, 'first', 'and that is over with the next press');
  const later = guarded(); await later.table.begin(); await later.land('First'); later.document.defaultView.dispatchEvent(new Event('resize')); await later.land('Start again', 1500, [40, 600]); assert.equal(later.table.puzzle.id, 'first');
});

test('Start again comes last, and so does leaving the pieces alone, which takes its place', async () => {
  const it = visit({storage: store({...saved('first', whole(), 7), ...saved('second', tipOut(9))})}); await it.table.begin();
  await it.press('First'); assert.deepEqual(it.buttons(), ['Put it down', 'Start again']); assert.equal(it.focus(), 'Put it down'); await it.press('Put it down');
  await it.press('Second'); assert.deepEqual(it.buttons(), ['Carry on with this one', 'Put it down', 'Start again']);
  await it.press('Start again'); assert.deepEqual(it.buttons(), ['Tip them back in', 'Leave them as they are']); assert.equal(it.focus(), 'Leave them as they are');
});

test('Enter held down presses one button, not whatever is given focus next', async () => {
  const it = visit({storage: store(saved('first', tipOut(9)))}); await it.table.begin();
  const hold = async label => { it.all(n => n.tag === 'button' && n.reachable && (n.attributes['aria-label'] ?? n.textContent).startsWith(label))[0].focus(); it.enter(); await settled(); const after = it.buttons(); for (let i = 0; i < 5; i++) { it.enter(true); await settled(); } assert.deepEqual(it.buttons(), after, label); };
  await hold('First'); assert.equal(it.table.boxes.raised, 'first');
  await hold('Put it down'); assert.equal(it.table.boxes.raised, null);
  await hold('First'); await hold('Start again'); assert.equal(it.question(), ASK);
  await hold('Leave them as they are'); assert.equal(it.question(), undefined);
  await hold('Carry on'); assert.equal(it.table.puzzle.id, 'first'); await hold('Look at the lid: '); await hold('Put it down'); assert.equal(it.table.boxes.raised, null);
  await hold('Choose another box'); assert.equal(it.table.boxes.raised, null);
  // A key held since before the table was there, and one held as it goes.
  const sit = it.document.createElement('button'); let sat = 0; sit.tag = 'button'; sit.addEventListener('click', () => sat++);
  sit.focus(); it.enter(); it.all(n => n.tag === 'button' && n.reachable)[0].focus(); assert.equal(it.enter(true), true); assert.equal(it.table.boxes.raised, null);
  it.all(n => n.textContent === 'Step back')[0].focus(); it.enter(); assert.equal(it.left.length, 1); sit.focus(); it.enter(true); assert.equal(sat, 1);
  // The rest of the page is left alone, and so are the zoom buttons, which may be held.
  sit.focus(); it.enter(); assert.equal(it.enter(true), false);
  await it.table.open('first'); const {scale} = it.table.view, closer = it.button('Zoom in'); closer.focus(); it.enter(); const once = it.table.view.scale; assert.ok(once > scale); it.enter(true); assert.ok(it.table.view.scale > once);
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

test('a picture that keeps failing leaves nothing behind for each lid that went without it', async () => {
  let fail = true; const shown = [], it = visit({loadImage: url => url === pictureUrl('first', true) && fail ? Promise.reject(new Error('404')) : Promise.resolve(picture)});
  await it.table.begin(); await settled(); for (let n = 0; n < 6; n++) { await it.press('First'); it.table.back(); }
  const {createElement} = it.document; it.document.createElement = tag => { const node = createElement(tag); if (tag === 'img') shown.push(node); return node; };
  fail = false; await it.press('First'); await settled(); assert.equal(shown.length, 2, 'one for the box and one for the lid in the hand'); assert.ok(shown.every(node => node.parentNode.reachable || node.parentNode.parentNode.parentNode.parentNode.style.visibility === 'hidden'));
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

// A browser gives a touch to whatever can be pressed within the finger's reach, up to 16 px away.
test('a finger beside a box, Start again or Tip them back in does not press it', async () => {
  const it = visit({storage: store(saved('first', tipOut(9)))}), kept = () => it.storage.getItem(`${JIGSAW_KEY}:first`), before = kept();
  const nearly = label => it.press(label, 1000, 0, true);
  await it.table.begin();
  await nearly('First'); assert.equal(it.table.boxes.raised, null, 'the box stays on the table'); await it.press('First'); assert.equal(it.table.boxes.raised, 'first');
  await nearly('Start again'); assert.equal(it.question(), undefined); await it.press('Start again'); assert.ok(it.question());
  await nearly('Tip them back in'); assert.ok(it.question(), 'still asking'); assert.equal(kept(), before);
  await nearly('Leave them as they are'); assert.equal(it.question(), undefined, 'the answers that undo nothing are as easy as ever'); await nearly('Put it down'); assert.equal(it.table.boxes.raised, null); assert.equal(kept(), before);
  // A key has no place, and an earlier near miss is not held against it.
  const button = it.all(n => n.tag === 'button' && n.reachable && n.attributes['aria-label']?.startsWith('First'))[0]; await nearly('First'); button.click(); assert.equal(it.table.boxes.raised, 'first');
});

test('a press on the table is over once it ends, and is not held against a later one without a press of its own', async () => {
  const it = visit(); await it.table.begin(); const box = it.button('First. Still in its box.');
  it.document.elementFromPoint = () => it.canvas; it.canvas.fire('pointerdown', 5, 5); it.root.dispatchEvent(Object.assign(new Event('click'), {detail: 1}));
  box.click(1); assert.equal(it.table.boxes.raised, 'first');
});

test('what a click is judged by is still there when the click reaches its button', async () => {
  const it = visit({storage: store(saved('first', tipOut(9)))}); await it.table.begin(); const kept = it.storage.getItem(`${JIGSAW_KEY}:first`);
  // A finger beside the button: the browser gives it the click, though something else was under it.
  const beside = async label => { ahead += 1000; const button = it.button(label); it.document.elementFromPoint = () => it.root; button.fire('pointerdown', 5, 5); button.click(1); await settled(); it.document.elementFromPoint = () => null; };
  await it.press('First'); await beside('Start again'); assert.equal(it.question(), undefined); await it.press('Start again'); assert.equal(it.question(), ASK);
  await beside('Tip them back in'); assert.equal(it.question(), ASK); assert.equal(it.table.puzzle, null); assert.equal(it.storage.getItem(`${JIGSAW_KEY}:first`), kept);
});

// ——— A puzzle kept by a later version ———

const KEPT = `${JIGSAW_KEY}:first`, UNKEPT = "This browser isn't keeping your puzzle.";
const aheadOf = (state, change = {version: 2}) => ({[KEPT]: JSON.stringify({...pack('first', state, {rev: 40, view: null, done: 9}), ...change})});

test('a box from a later version stays shut and untouched, says nothing of itself, and the others open', async () => {
  for (const [name, change] of [['a later version', {version: 2}], ['a later cut', {cut: CUT + 1}]]) {
    const later = aheadOf(tipOut(9), change), text = later[KEPT], asked = [], it = visit({storage: store(later), loadImage: async url => { asked.push(url); return picture; }}), same = () => { assert.equal(it.storage.getItem(KEPT), text, name); assert.equal(it.storage.getItem(`${KEPT}:unreadable`), null, name); };
    await it.table.begin(); same();
    assert.deepEqual(it.buttons(), ['First.', 'Second. Still in its box.', 'Step back'], name); assert.deepEqual(it.all(n => n.tag === 'em').map(n => n.textContent), ['', 'Still in its box']);
    await it.press('First'); assert.deepEqual(it.buttons(), ['Open this box', 'Put it down'], 'and nothing that would tip it out'); assert.equal(it.said(), '');
    for (let n = 0; n < 2; n++) { await it.press('Open this box'); assert.equal(it.said(), SHUT, name); assert.equal(it.table.puzzle, null); assert.equal(it.table.boxes.raised, 'first'); same(); }
    assert.ok(!asked.includes(pictureUrl('first')), 'its picture is of no use'); assert.equal(it.memory.open, null);
    it.table.startAgain('first'); await settled(); assert.equal(it.table.puzzle, null, 'however it is asked'); same();
    await it.press('Put it down'); await it.press('Second'); await it.press('Open this box'); assert.equal(it.table.puzzle.id, 'second'); it.nudge(); it.table.render(); assert.notEqual(it.said(), UNKEPT); assert.deepEqual(it.record('second').state, it.table.state); same();
    it.table.close(); same();
  }
});

test('left out by a later version, it is still the one left out, and the boxes are there', async () => {
  const later = aheadOf(tipOut(9)), it = visit({storage: store({...later, ...leftOut('first')})}); assert.equal(await it.table.begin(), true);
  assert.equal(it.table.puzzle, null); assert.equal(it.said(), SHUT); assert.equal(it.memory.open, 'first'); assert.equal(it.storage.getItem(KEPT), later[KEPT]); assert.equal(it.buttons()[0], 'First.');
});

test('a box that a later version takes up while its lid is up here stays shut too', async () => {
  const later = aheadOf(tipOut(50)), mine = saved('first', tipOut(9));
  for (const [first, then] of [[['Carry on with this one'], []], [['Start again'], ['Open this box']], [['Start again', 'Tip them back in'], []]]) {
    const it = visit({storage: store(mine)}); await it.table.begin(); await it.press('First');
    for (const label of first.slice(0, -1)) await it.press(label);
    it.storage.setItem(KEPT, later[KEPT]); for (const label of [first.at(-1), ...then]) await it.press(label);
    assert.equal(it.said(), SHUT, first.join()); assert.equal(it.table.puzzle, null); assert.equal(it.storage.getItem(KEPT), later[KEPT]); assert.equal(it.storage.getItem(`${KEPT}:unreadable`), null);
  }
  // Or while its picture is on the way.
  let come; const it = visit({storage: store(mine), loadImage: url => url === pictureUrl('first') ? new Promise(done => { come = () => done(picture); }) : Promise.resolve(picture)});
  await it.table.begin(); await it.press('First'); await it.press('Carry on with this one'); it.storage.setItem(KEPT, later[KEPT]); come(); await settled();
  assert.equal(it.said(), SHUT); assert.equal(it.table.puzzle, null); assert.equal(it.storage.getItem(KEPT), later[KEPT]);
});

test('a puzzle on the table goes on in memory once a later version has taken it up, and that is said once, of that puzzle alone', async () => {
  const later = aheadOf(tipOut(50))[KEPT], it = visit({storage: store(saved('first', tipOut(9)))}); await it.table.open('first'); it.nudge(); assert.equal(it.record('first').rev, 2);
  it.storage.setItem(KEPT, later); const same = () => { assert.equal(it.storage.getItem(KEPT), later); assert.equal(it.storage.getItem(`${KEPT}:unreadable`), null); };
  const before = it.table.state; it.nudge(); assert.notDeepEqual(it.table.state, before); assert.notDeepEqual(it.table.state, tipOut(50)); it.table.render(); assert.equal(it.said(), UNKEPT); same();
  it.table.say(''); it.nudge(); it.table.render(); assert.equal(it.said(), '', 'once'); same();
  const {state} = it.table; await it.press('Choose another box'); assert.equal(it.buttons()[0], 'First. Just as you left it.'); same();
  await it.press('Second'); await it.press('Open this box'); it.nudge(); it.table.render(); assert.notEqual(it.said(), UNKEPT, 'the other one is kept'); assert.deepEqual(it.record('second').state, it.table.state);
  await it.press('Choose another box'); await it.press('First'); await it.press('Carry on with this one'); assert.deepEqual(it.table.state, state); same();
  await it.press('Look at the lid'); await it.press('Start again'); await it.press('Tip them back in', 3000); assert.notDeepEqual(it.table.state, state, 'tipped out by their own hand'); same();
  it.table.close(); same();
});

test('one that could not be kept while nobody could be told is not mentioned over another puzzle, but over its own', async () => {
  const it = visit({storage: store(saved('first', tipOut(9)))}); await it.table.open('first'); it.storage.setItem(KEPT, aheadOf(tipOut(50))[KEPT]);
  const index = it.clear(), [x, y] = it.at(index); it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 30, y);
  it.table.showBoxes(); await it.table.open('second'); it.nudge(); it.table.render(); assert.notEqual(it.said(), UNKEPT);
  await it.table.open('first'); it.table.render(); assert.equal(it.said(), UNKEPT);
});

test('each puzzle that a later version takes up is mentioned once, and one that is kept never is', async () => {
  const it = visit({storage: store({...saved('first', tipOut(9)), ...saved('second', tipOut(10))})}), later = id => it.storage.setItem(`${JIGSAW_KEY}:${id}`, aheadOf(tipOut(50))[KEPT]), told = () => { it.nudge(); it.table.render(); return it.said() === UNKEPT; };
  await it.table.open('first'); later('first'); assert.equal(told(), true);
  await it.table.open('second'); it.table.render(); assert.notEqual(it.said(), UNKEPT); assert.equal(told(), false, 'it is kept');
  later('second'); assert.equal(told(), true, 'until it no longer is'); await it.table.open('first'); assert.equal(told(), false); await it.table.open('second'); assert.equal(told(), false);
});

test('where every call to storage throws it is said once in all, whichever puzzles are worked on', async () => {
  const deny = () => { throw new Error('denied'); }, storage = {getItem: deny, setItem: deny, removeItem: deny}, it = visit({storage}); let times = 0;
  const work = () => { it.nudge(); it.table.render(); if (it.said() === UNKEPT) times++; it.table.say(''); };
  await it.table.begin(); await it.press('First'); await it.press('Open this box'); work(); assert.equal(times, 1); work();
  await it.press('Choose another box'); await it.press('Second'); await it.press('Open this box'); assert.equal(it.table.puzzle.id, 'second'); work(); work();
  await it.press('Choose another box'); await it.press('First'); await it.press('Carry on with this one'); work(); assert.equal(times, 1);
});

test('nor is it said over the boxes, but over the next puzzle opened', async () => {
  const it = visit({storage: null}); await it.table.open('first'); const index = it.clear(), [x, y] = it.at(index);
  it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 30, y); it.table.showBoxes(); it.table.render(); assert.notEqual(it.said(), UNKEPT);
  await it.table.open('second'); it.table.render(); assert.equal(it.said(), UNKEPT);
});

test('nor is it said over a puzzle that is kept, once storage answers again', async () => {
  const kept = store(saved('second', tipOut(10))), {getItem} = kept; kept.getItem = () => { throw new Error('denied'); };
  const it = visit({storage: kept}); await it.table.open('first'); const index = it.clear(), [x, y] = it.at(index);
  it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + 30, y); it.table.showBoxes(); kept.getItem = getItem;   // put down with nobody told yet
  await it.table.open('second'); assert.deepEqual(it.table.state, tipOut(10)); it.table.render(); assert.notEqual(it.said(), UNKEPT); it.nudge(); it.table.render(); assert.notEqual(it.said(), UNKEPT);
  assert.deepEqual(it.record('second').state, it.table.state);
});

test('one finished after a later version has taken it up is hung for the visit, and nothing is written', async () => {
  const nearly = whole(); nearly.pieces[199] = {x: 105000, y: 58000, turn: 0, group: 199};
  const it = visit({storage: store({...saved('first', nearly), ...leftOut('first')})}); await it.table.begin(); const later = aheadOf(tipOut(50))[KEPT]; it.storage.setItem(KEPT, later);
  const [x, y] = it.at(199), home = [31500 + 19 * PIECE[0] - 105000, 17800 + 9 * PIECE[1] - 58000].map(v => v * it.table.view.scale / 100);
  it.canvas.fire('pointerdown', x, y); it.canvas.fire('pointermove', x + home[0], y + home[1]); it.canvas.fire('pointerup', x + home[0], y + home[1]);
  assert.equal(isComplete(it.table.state), true); it.table.render(); assert.equal(it.table.whole, 'first'); it.table.putDown(); it.table.close();
  assert.deepEqual(it.memory.finished(), ['first']); assert.equal(it.memory.open, null); assert.equal(it.storage.getItem(KEPT), later);
});
