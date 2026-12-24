import {required} from '../shared/guards.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNT, PIECE, TABLE, cutEdges, groupOf, pack, tipOut, unpack } from '../shared/jigsaw.ts';
import { JIGSAW_KEY } from '../public/space/jigsaw/memory.ts';
import { NATURAL, PHONE_PIECE, fitScale, maxScale, firstView, wholeTable, clampView, zoomAt, panBy, toTable, toScreen, edgeScroll, turnSpot } from '../public/space/jigsaw/table-view.ts';
import { TableInput } from '../public/space/jigsaw/table-input.ts';
import { drawPieces, glideBetween, hitPiece, makeSprites, outlines } from '../public/space/jigsaw/table-draw.ts';
import { LAPTOP, StubCanvas, context, page, picture, store } from './jigsaw-page.ts';

const PHONE = {width: 390, height: 844}, SIDEWAYS = {width: 844, height: 390}, WALL = {width: 3840, height: 2160};
const LIMITS = [LAPTOP.width, LAPTOP.height];
const near = (a: readonly number[], b: readonly number[], within: number = 1) => assert.ok(Math.abs(a[0] - b[0]) <= within && Math.abs(a[1] - b[1]) <= within, `${a} is not ${b}`);

// ——— The view ———

test('the first view fits the table, unless pieces would be tiny', () => {
  assert.equal(firstView(LAPTOP).scale, fitScale(LAPTOP));
  for (const screen of [PHONE, SIDEWAYS]) assert.equal(firstView(screen).scale * PIECE[0] / 100, PHONE_PIECE);
  // Either side of the 28 px threshold.
  assert.equal(firstView({width: 1121, height: 2000}).scale, 1121 / 1200);
  assert.equal(firstView({width: 1119, height: 2000}).scale * PIECE[0] / 100, PHONE_PIECE);
  for (const screen of [LAPTOP, PHONE]) near(toTable(firstView(screen), screen, [screen.width / 2, screen.height / 2]), [TABLE[0] / 2, TABLE[1] / 2]);
});

test('zoom keeps the point under the cursor, between the whole table and natural size', () => {
  for (const screen of [LAPTOP, PHONE, SIDEWAYS, WALL]) for (const factor of [1.07, 1.4, .8]) {
    const view = clampView({x: 50000, y: 30000, scale: (fitScale(screen) + maxScale(screen)) / 2}, screen), point = [screen.width * .4, screen.height * .55];
    const next = zoomAt(view, screen, point, factor);
    near(toTable(next, screen, point), toTable(view, screen, point));
    near(toScreen(next, screen, toTable(next, screen, point)), point, 1e-6);
  }
  for (const screen of [LAPTOP, PHONE, SIDEWAYS, WALL]) {
    const view = firstView(screen), point = [10, 10];
    assert.equal(zoomAt(view, screen, point, 1000).scale, maxScale(screen));
    assert.equal(zoomAt(view, screen, point, .001).scale, fitScale(screen));
  }
  assert.equal(maxScale(LAPTOP), NATURAL);
  assert.equal(maxScale(WALL), fitScale(WALL), 'a big screen already shows more than natural size');
});

test('any table edge can reach the middle of the screen', () => {
  for (const screen of [LAPTOP, PHONE, WALL]) for (const scale of [fitScale(screen), maxScale(screen)]) {
    const view = {x: 60000, y: 33000, scale}, middle = [screen.width / 2, screen.height / 2];
    near(toTable(panBy(view, screen, 1e6, 1e6), screen, middle), [0, 0]);
    near(toTable(panBy(view, screen, -1e6, -1e6), screen, middle), TABLE);
  }
  const moved = panBy({x: 60000, y: 33000, scale: 2}, LAPTOP, 10, -20);
  near([moved.x, moved.y], [59500, 34000]);
});

test('dragging to the edge of the screen scrolls, but only toward more table', () => {
  const view = {x: 60000, y: 33000, scale: 2.5}, from = [700, 400];
  assert.equal(edgeScroll(view, LAPTOP, [700, 500], from, .016), view);
  assert.ok(edgeScroll(view, LAPTOP, [1435, 400], from, .016).x > view.x);
  assert.ok(edgeScroll(view, LAPTOP, [5, 400], from, .016).x < view.x);
  assert.ok(edgeScroll(view, LAPTOP, [700, 835], from, .016).y > view.y);
  assert.equal(edgeScroll(view, LAPTOP, [30, 400], [10, 400], .016), view, 'a piece picked up at the edge and brought inward does not scroll');
  const all = firstView(LAPTOP);
  assert.equal(edgeScroll({...all, x: 0}, LAPTOP, [5, 400], from, .016).x, 0);
  assert.equal(edgeScroll(all, LAPTOP, [700, 835], from, .016), all, 'the near edge is already in view');
});

test('a table small enough to fit scrolls back when it has been pushed partly out of sight, and no further than its edge', () => {
  const whole = wholeTable(LAPTOP), middle = [LAPTOP.width / 2, LAPTOP.height / 2];
  for (const [push, pointer, axis, edge] of [[[540, 0], [LAPTOP.width - 5, 400], 0, TABLE], [[-540, 0], [5, 400], 0, [0, 0]], [[0, 300], [700, LAPTOP.height - 5], 1, TABLE], [[0, -300], [700, 5], 1, [0, 0]]] as const) {
    let view = panBy(whole, LAPTOP, ...push as [number, number]), steps = 0;
    const out = () => toScreen(view, LAPTOP, edge)[axis], limit = axis ? LAPTOP.height : LAPTOP.width, before = out();
    assert.ok(before > limit || before < 0, 'part of it is out of sight');
    for (let next; (next = edgeScroll(view, LAPTOP, pointer, middle, .016)) !== view; steps++) { assert.ok(steps < 200); view = next; }
    assert.ok(steps > 0, `${push}`); assert.ok(Math.abs(out() - (edge === TABLE ? limit : 0)) < 1e-6 || out() >= 0 && out() <= limit, `${push}: ${out()}`);
    assert.equal(edgeScroll(view, LAPTOP, middle.map((v, i) => i === axis ? (pointer[i] < v ? LIMITS[i] - 5 : 5) : v), middle, .016), view, 'its other side is in view and stays');
  }
});

// The buttons of a phone take two rows, 104 px of the 844.
test('Turn stands beside its piece, wholly clear of the buttons below, those above and the lid', () => {
  const size = [72, 44], apart = ([x, y]: readonly number[], [l, t, r, b]: readonly number[]) => x >= r || x + size[0] <= l || y >= b || y + size[1] <= t;
  const lid = {left: 1180, top: 66, right: 1440, bottom: 270};
  for (const [screen, bottom, rest] of [[PHONE, 720, null], [SIDEWAYS, 320, null], [LAPTOP, 770, lid], [{width: 320, height: 480}, 366, null]] as const) {
    for (let x = 1; x < screen.width; x += 13) for (let y = 1; y < screen.height; y += 13) {
      const at = turnSpot([x, y], 40, screen, {bottom, lid: rest});
      assert.ok(at[0] >= 8 && at[0] + size[0] <= screen.width - 8 && at[1] >= 66 && at[1] + size[1] <= bottom, `${x}, ${y} on ${screen.width}: ${at}`);
      if (rest) assert.ok(apart(at, [rest.left, rest.top, rest.right, rest.bottom]), `${x}, ${y}: ${at} is on the lid`);
    }
  }
  assert.deepEqual(turnSpot([168, 400], 40, PHONE, {bottom: 720}), [208, 378], 'level with it, on the right where there is room');
  assert.deepEqual(turnSpot([340, 400], 40, PHONE, {bottom: 720}), [228, 378], 'and otherwise on the left');
});

// ——— Pointers ———

// Pieces 3 and 4 are joined and lie either side of x = 100. Piece 9 is loose, beyond x = 200. The rest is bare table.
function input() {
  const canvas = new StubCanvas(), calls: [string,...unknown[]][] = [];
  const record = (name: string) => (...args: unknown[]) => calls.push([name, ...args]);
  const on = {pick: record('pick'), dragTo: record('dragTo'), drop: record('drop'), turn: record('turn'), pan: record('pan'), zoom: record('zoom')};
  const it = new TableInput(canvas, {hit: ([x, y]: readonly number[]) => y > 300 ? -1 : x > 200 ? 9 : x > 100 ? 4 : 3, together: (a, b) => a === b || a + b === 7, on});
  const names = () => calls.map(c => c[0]);
  return {canvas, calls, it, names, count: (name: string) => names().filter(n => n === name).length};
}

test('six pixels makes a drag', () => {
  const a = input();
  a.canvas.fire('pointerdown', 50, 50); a.canvas.fire('pointermove', 53, 54); a.canvas.fire('pointerup', 53, 54);
  assert.deepEqual(a.names(), ['pick', 'drop']);
  assert.equal(a.calls[0][1], 3);
  const b = input();
  b.canvas.fire('pointerdown', 50, 50); b.canvas.fire('pointermove', 56, 50);
  assert.deepEqual(b.calls.at(-1), ['dragTo', 3, 6, 0]);
  b.canvas.fire('pointermove', 52, 40);
  assert.deepEqual(b.calls.at(-1), ['dragTo', 3, 2, -10], 'distances run from the press, and a drag stays a drag');
  b.canvas.fire('pointerup', 52, 40);
  assert.deepEqual(b.calls.at(-1), ['drop', 3]);
  b.canvas.fire('pointermove', 90, 90, {buttons: 0});
  assert.equal(b.count('dragTo'), 2);
});

test('a wobbling double-click turns once, on a loose piece and on a group', () => {
  // On the group the second press lands across the seam, on the other piece.
  for (const [x, index] of [[250, 9], [99, 4]]) {
    const {canvas, calls, count} = input();
    canvas.fire('pointerdown', x, 50, {at: 1000}); canvas.fire('pointermove', x + 3, 50, {at: 1040}); canvas.fire('pointerup', x + 3, 50, {at: 1080});
    canvas.fire('pointerdown', x + 3, 50, {at: 1340}); canvas.fire('pointermove', x + 3, 53, {at: 1360}); canvas.fire('pointerup', x + 3, 53, {at: 1400});
    assert.equal(count('turn'), 1); assert.equal(count('dragTo'), 0);
    assert.deepEqual(calls.at(-1), ['turn', index, 1]);
    canvas.fire('pointerdown', x + 3, 50, {at: 1500}); canvas.fire('pointerup', x + 3, 50, {at: 1550});
    assert.equal(count('turn'), 1, 'a third press starts again');
  }
  const slow = input();
  for (const at of [1000, 1351]) { slow.canvas.fire('pointerdown', 250, 50, {at}); slow.canvas.fire('pointerup', 250, 50, {at: at + 50}); }
  assert.equal(slow.count('turn'), 0);
  const two = input();
  for (const [x, at] of [[190, 1000], [210, 1200]]) { two.canvas.fire('pointerdown', x, 50, {at}); two.canvas.fire('pointerup', x, 50, {at: at + 50}); }
  assert.equal(two.count('turn'), 0, 'quick taps on two pieces choose each');
  const drag = input();
  drag.canvas.fire('pointerdown', 250, 50, {at: 1000}); drag.canvas.fire('pointerup', 250, 50, {at: 1050});
  drag.canvas.fire('pointerdown', 250, 50, {at: 1200}); drag.canvas.fire('pointermove', 290, 50, {at: 1220}); drag.canvas.fire('pointerup', 290, 50, {at: 1300});
  assert.equal(drag.count('turn'), 0, 'a click and then a drag is a drag');
});

test('a second finger puts the piece down and pinches', () => {
  const {canvas, calls, names} = input(), finger = (id: number) => ({pointerId: id, pointerType: 'touch'});
  canvas.fire('pointerdown', 250, 100, finger(1)); canvas.fire('pointermove', 270, 100, finger(1));
  canvas.fire('pointerdown', 370, 100, finger(2));
  assert.deepEqual(names(), ['pick', 'dragTo', 'drop']);
  canvas.fire('pointermove', 470, 100, finger(2));
  assert.deepEqual(calls.slice(3), [['pan', 50, 0], ['zoom', [370, 100], 2]]);
  canvas.fire('pointerup', 470, 100, finger(2)); canvas.fire('pointermove', 280, 105, finger(1));
  assert.deepEqual(calls.at(-1), ['pan', 10, 5], 'the finger left behind moves the view, not a piece');
  assert.equal(names().filter(n => n === 'drop').length, 1);
});

test('a cancelled pointer drops the piece where it is', () => {
  for (const end of [(c: StubCanvas) => c.fire('pointercancel', 0, 0), (c: StubCanvas) => c.fire('lostpointercapture', 0, 0, {buttons: 0})]) {
    const {canvas, calls, count} = input();
    canvas.fire('pointerdown', 250, 100); canvas.fire('pointermove', 280, 120); end(canvas);
    assert.deepEqual(calls.at(-1), ['drop', 9]); assert.equal(count('dragTo'), 1);
    canvas.fire('pointerdown', 250, 100); canvas.fire('pointerup', 250, 100);
    assert.equal(count('turn'), 0);
  }
});

test('the right button turns only what is being held', () => {
  const {canvas, calls, count} = input();
  canvas.fire('pointerdown', 250, 100, {button: 2, buttons: 2}); canvas.fire('pointerup', 250, 100, {button: 2});
  assert.equal(calls.length, 0);
  assert.ok(canvas.fire('contextmenu', 250, 100).defaultPrevented);
  // Pressing another button while one is down arrives as a move.
  canvas.fire('pointerdown', 250, 100); canvas.fire('pointermove', 250, 100, {button: 2, buttons: 3});
  assert.deepEqual(calls.at(-1), ['turn', 9, 1]);
  // Chrome drops its capture as the right button comes up. The piece stays in the hand, and capture is taken again.
  let captures = 0; canvas.setPointerCapture = () => { captures++; };
  canvas.fire('pointermove', 250, 100, {button: 2, buttons: 1}); canvas.fire('lostpointercapture', 250, 100);
  assert.deepEqual([captures, count('drop')], [1, 0]);
  canvas.fire('pointermove', 270, 100); assert.deepEqual(calls.at(-1), ['dragTo', 9, 20, 0]);
  canvas.fire('pointermove', 250, 100, {button: 0, buttons: 2});
  assert.deepEqual(calls.at(-1), ['drop', 9], 'the left button came up first');
  canvas.fire('pointerup', 250, 100, {button: 2});
  assert.equal(count('drop'), 1); assert.equal(count('turn'), 1);
});

test('bare table moves the view, and the wheel zooms at the pointer', () => {
  const {canvas, calls} = input();
  canvas.fire('pointerdown', 50, 400); canvas.fire('pointermove', 53, 396); canvas.fire('pointermove', 60, 396); canvas.fire('pointerup', 60, 396);
  assert.deepEqual([...calls], [['pan', 3, -4], ['pan', 7, 0]]);
  const wheel = canvas.fire('wheel', 80, 90, {deltaY: -100});
  assert.ok(wheel.defaultPrevented);
  assert.equal(required(calls.at(-1), 'at result')[0], 'zoom'); assert.deepEqual(required(calls.at(-1), 'at result')[1], [80, 90]); assert.ok(Number(required(calls.at(-1), 'at result')[2]) > 1);
  canvas.fire('wheel', 80, 90, {deltaY: 100}); assert.ok(Number(required(calls.at(-1), 'at result')[2]) < 1);
});

test('dispose puts down what is held and stops listening', () => {
  const {canvas, calls, it} = input();
  canvas.fire('pointerdown', 250, 100); it.dispose();
  assert.deepEqual(calls.at(-1), ['drop', 9]);
  const {length} = calls;
  canvas.fire('pointerdown', 250, 100); assert.equal(calls.length, length);
});

// ——— Finding and moving pieces ———

test('a press finds the topmost piece by its outline, not its box', () => {
  const shapes = outlines(cutEdges(1041)), state = tipOut(3), [low, high] = [30, 31];
  const place = (index: number, x: number, y: number, turn: number = 0) => { state.pieces[index] = {x, y, turn, group: index}; };
  state.pieces.forEach((p, i) => place(i, 500, 500));
  place(low, 60000, 30000); place(high, 61000, 30000);
  state.order = [...state.order.filter(i => i !== low && i !== high), high, low];
  assert.equal(hitPiece(state, shapes, [60500, 30000]), low);
  state.order = [...state.order.filter(i => i !== low && i !== high), low, high];
  assert.equal(hitPiece(state, shapes, [60500, 30000]), high);
  assert.equal(hitPiece(state, shapes, [60000 - 4500, 30000 - 4500]), -1);
  // Whatever way it is turned, the tab is where it is drawn.
  const reach = shapes[low].reduce((a, p) => Math.hypot(...p) > Math.hypot(...a) ? p : a), tip = reach.map(v => v * .97);
  for (let turn = 0; turn < 4; turn++) {
    place(low, 60000, 30000, turn); place(high, 90000, 60000);
    const angle = turn * Math.PI / 2, [x, y] = [tip[0] * Math.cos(angle) - tip[1] * Math.sin(angle), tip[0] * Math.sin(angle) + tip[1] * Math.cos(angle)];
    let found = 0;
    for (let a = -9; a <= 9; a++) { const t = a * Math.PI / 180; if (hitPiece(state, shapes, [60000 + x * Math.cos(t) - y * Math.sin(t), 30000 + x * Math.sin(t) + y * Math.cos(t)]) === low) found++; }
    assert.ok(found > 0, `turn ${turn}`);
  }
});

test('a piece glides from where it was drawn to where it now lies', () => {
  const before = tipOut(3), after = {order: before.order, pieces: before.pieces.slice()}, index = 12, p = before.pieces[index];
  after.pieces[index] = {...p, x: p.x + 300, y: p.y - 200, turn: (p.turn + 1) % 4};
  const moves = glideBetween(before, after, index);
  assert.deepEqual([...moves.keys()], [index]);
  const {pivot, dx, dy, angle} = required(moves.get(index), 'piece move');
  assert.deepEqual([pivot, dx, dy], [[p.x + 300, p.y - 200], -300, 200]);
  assert.ok(Math.abs(angle + Math.PI / 2) < 1e-9, 'a quarter turn comes from the left, never the long way round');
  assert.equal(glideBetween(before, before, index).size, 0);
});

// ——— The table ———

test('the pieces can be drawn alone, for the desk', () => {
  page();
  const ctx = context(); let filled = 0; ctx.fillRect = () => { filled++; };
  drawPieces(ctx, {state: tipOut(3), sprites: makeSprites({width: 836, height: 470}, cutEdges(1041)), width: 2048, height: 1126});
  assert.equal(ctx.draws, 2 * COUNT, 'a shadow and a face each'); assert.equal(filled, 0, 'and no table beneath them');
});

test('resizing mid-drag keeps the piece', async () => {
  const {root, table, canvas, at, clear} = page();
  await table.open('first'); table.render();
  const index = clear(), start = at(index), before = required(table.state, 'table.state').pieces[index];
  const press: [number, number] = [start[0] + 4, start[1] - 3], grab = toTable(required(table.view, 'table.view'), LAPTOP, press).map((v, i) => v - [before.x, before.y][i]);
  const held = (pointer: number[]) => near([required(table.state, 'table.state').pieces[index].x, required(table.state, 'table.state').pieces[index].y], toTable(required(table.view, 'table.view'), required(root.size, 'root.size'), pointer).map((v, i) => Math.min(Math.max(v - grab[i], 0), TABLE[i])));
  canvas.fire('pointerdown', ...press); canvas.fire('pointermove', press[0] + 40, press[1] + 20); held([press[0] + 40, press[1] + 20]);
  for (const size of [{width: 1200, height: 700}, {width: 900, height: 1300}]) {
    root.size = size; table.resize(); table.render();
    held([press[0] + 40, press[1] + 20]);
  }
  canvas.fire('pointermove', press[0] + 10, press[1] + 60); held([press[0] + 10, press[1] + 60]);
  canvas.fire('pointerup', press[0] + 10, press[1] + 60); held([press[0] + 10, press[1] + 60]);
});

test('a press changes nothing, and a drop or a turn restacks and saves', async () => {
  const {storage, table, canvas, at, clear, record, cues} = page();
  await table.open('first');
  const index = clear(), before = required(table.state, 'before'), writes = required(storage, 'storage').writes, [x, y] = at(index);
  canvas.fire('pointerdown', x, y, {at: 0}); canvas.fire('pointerup', x, y, {at: 50});
  assert.equal(table.state, before); assert.equal(required(storage, 'storage').writes, writes);
  canvas.fire('pointerdown', x, y, {at: 200}); canvas.fire('pointerup', x, y, {at: 250});
  assert.equal(required(table.state, 'table.state').pieces[index].turn, (before.pieces[index].turn + 1) % 4);
  assert.equal(required(table.state, 'table.state').order.at(-1), index);
  assert.deepEqual(required(record('first'), 'record result').state, table.state);
  canvas.fire('pointerdown', x, y, {at: 2000}); canvas.fire('pointermove', x + 30, y, {at: 2100});
  assert.notDeepEqual(required(record('first'), 'record result').state, table.state, 'nothing is written while it is in the air');
  canvas.fire('pointerup', x + 30, y, {at: 2200});
  assert.deepEqual(required(record('first'), 'record result').state, table.state);
  assert.ok(cues.includes('rest'));
});

test('a right-click while holding turns the piece in the hand, and it stays under the pointer', async () => {
  const {table, canvas, at, clear} = page();
  await table.open('first');
  const index = clear(), {turn} = required(table.state, 'table.state').pieces[index], [x, y] = at(index);
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 50, y); canvas.fire('pointermove', x + 50, y, {button: 2, buttons: 3});
  assert.equal(required(table.state, 'table.state').pieces[index].turn, (turn + 1) % 4);
  canvas.fire('pointermove', x + 60, y + 10); near(at(index), [x + 60, y + 10], .1);
  canvas.fire('pointerup', x + 60, y + 10);
});

// Two neighbours side by side with `gap` between them; the rest are out of the way at the far edge.
function pair(gap: number) {
  const state = tipOut(3);
  state.pieces = state.pieces.map((p, i) => ({x: 2000 + i % 100 * 1100, y: i < 100 ? 3000 : 63000, turn: 0, group: i}));
  state.pieces[50] = {x: 50000, y: 33000, turn: 0, group: 50}; state.pieces[51] = {x: 50000 + PIECE[0] + gap, y: 33000, turn: 0, group: 51};
  return JSON.stringify(pack('first', state, {rev: 1, view: null, done: null}));
}

test('a piece that clicks home while still held goes on following without a jump', async () => {
  const saved = pair(4000), {table, canvas, at, cues} = page({storage: store({[`${JIGSAW_KEY}:first`]: saved})});
  await table.open('first');
  for (let n = 0; n < 3; n++) { canvas.fire('pointerdown', ...at(51), {at: n * 1000}); canvas.fire('pointerup', ...at(51), {at: n * 1000 + 40}); canvas.fire('pointerdown', ...at(51), {at: n * 1000 + 200}); canvas.fire('pointerup', ...at(51), {at: n * 1000 + 240}); }
  assert.equal(required(table.state, 'table.state').pieces[51].turn, 3);
  const [x, y] = at(51), pull = -(4000 - 400) / 100 * required(table.view, 'table.view').scale;
  canvas.fire('pointerdown', x, y, {at: 9000}); canvas.fire('pointermove', x + pull, y, {at: 9100}); canvas.fire('pointermove', x + pull, y, {button: 2, buttons: 3, at: 9200});
  assert.deepEqual(groupOf(required(table.state, 'table.state'), 50), [50, 51]); assert.ok(cues.includes('join'));
  const home = at(51);
  canvas.fire('pointermove', x + pull + 1, y, {at: 9300}); near(at(51), [home[0] + 1, home[1]], .1);
  canvas.fire('pointerup', x + pull + 1, y, {at: 9400});
});

test('a piece in the air when the page hides is put down there', async () => {
  for (const leave of [({document}: ReturnType<typeof page>) => { document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); }, ({document}: ReturnType<typeof page>) => document.defaultView.dispatchEvent(new Event('pagehide')), ({table}: ReturnType<typeof page>) => table.close()]) {
    const it = page(), {table, canvas, at, clear, record} = it;
    await table.open('first');
    const index = clear(), [x, y] = at(index);
    canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 25, y + 12);
    const there = required(table.state, 'table.state').pieces[index]; leave(it);
    assert.deepEqual(required(record('first'), 'record result').state.pieces[index], there); assert.equal(required(record('first'), 'record result').state.order.at(-1), index);
  }
});

test('the view comes back too, and an untouched table is not written again', async () => {
  const storage = store(), one = page({storage});
  await one.table.open('first'); one.canvas.fire('wheel', 300, 300, {deltaY: -400}); one.table.close();
  const {writes} = storage, two = page({storage});
  await two.table.open('first');
  assert.deepEqual(two.table.view, required(one.record('first'), 'record result').view); assert.ok(required(two.table.view, 'two.table.view').scale > fitScale(LAPTOP));
  two.document.hidden = true; two.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(storage.writes, writes + 1, 'only which box is open');
});

test('a newer table from another tab is taken up once nothing is held', async () => {
  const storage = store(), {table, canvas, at, clear, record} = page({storage});
  await table.open('first');
  let index = clear(), [x, y] = at(index);
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 30, y); canvas.fire('pointerup', x + 30, y);
  const other = tipOut(99), saved = required(record('first'), 'saved'), theirs = JSON.stringify(pack('first', other, {rev: saved.rev + 5, view: null, done: 77}));
  storage.setItem(`${JIGSAW_KEY}:first`, theirs);
  index = clear(); [x, y] = at(index);
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 30, y); canvas.fire('pointermove', x + 30, y, {button: 2, buttons: 3});
  assert.notDeepEqual(table.state, other, 'still in the hand');
  canvas.fire('pointerup', x + 30, y);
  assert.deepEqual(table.state, other); assert.equal(storage.getItem(`${JIGSAW_KEY}:first`), theirs, 'and theirs was not written over');
  index = clear(); [x, y] = at(index);
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 30, y); canvas.fire('pointerup', x + 30, y);
  assert.deepEqual([required(record('first'), 'record result').rev, required(record('first'), 'record result').done], [saved.rev + 6, 77]);
});

// Two windows on one puzzle, both in view. `drag` moves a clear piece and says whether it stayed where it was put.
const hide = ({document}: ReturnType<typeof page>) => { document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); document.hidden = false; };
const look = ({canvas}: ReturnType<typeof page>) => { canvas.fire('wheel', 700, 400, {deltaY: -300}); canvas.fire('pointerdown', 2, 2); canvas.fire('pointermove', 60, 40); canvas.fire('pointerup', 60, 40); };
const drag = ({table, canvas, clear, at}: ReturnType<typeof page>) => { const index = clear(), [x, y] = at(index); canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 40, y + 30); const there = required(table.state, 'table.state').pieces[index]; canvas.fire('pointerup', x + 40, y + 30); const now = required(table.state, 'table.state').pieces[index]; return now.x === there.x && now.y === there.y; };

test('a window that is only looked at never costs the other one a move', async () => {
  const storage = store(), one = page({storage}); await one.table.open('first'); assert.ok(drag(one));
  const two = page({storage}); await two.table.open('first');
  for (let n = 0; n < 3; n++) {
    const {rev, state} = required(one.record('first'), 'stored puzzle'); look(one); hide(one);
    assert.deepEqual([required(one.record('first'), 'record result').rev, required(one.record('first'), 'record result').state], [rev, state]); if (!n) assert.deepEqual(required(one.record('first'), 'record result').view, one.table.view, 'how it is seen is kept');
    assert.ok(drag(two), `move ${n + 1} in the other window`); assert.deepEqual(required(one.record('first'), 'record result').state, two.table.state);
  }
  look(one); hide(one); assert.deepEqual(one.table.state, two.table.state, 'and it takes up theirs');
  const {rev} = required(one.record('first'), 'stored puzzle'); one.document.defaultView.dispatchEvent(new Event('pagehide')); assert.deepEqual([required(one.record('first'), 'record result').rev, required(one.record('first'), 'record result').view, required(one.record('first'), 'record result').state], [rev, one.table.view, two.table.state], 'though it is seen as it was seen last');
  assert.ok(drag(two)); assert.deepEqual(required(one.record('first'), 'record result').state, two.table.state);
});

test('nor does one that has only opened a new box', async () => {
  const storage = store(), one = page({storage}), two = page({storage}); await one.table.open('first'); await two.table.open('first');
  assert.deepEqual(two.table.state, one.table.state, 'there is one tipping out, not one for each');
  look(one); hide(one); assert.ok(drag(two)); assert.deepEqual(required(two.record('first'), 'record result').state, two.table.state);
});

// One store for two windows. What one writes reaches the other only once it is `told`, as in a browser, and a write of its own comes first.
const windows = () => {
  const shared = store(), each = () => { let seen: Record<string, string | null> = {}; return {storage: {getItem: (k: string) => k in seen ? seen[k] : shared.getItem(k), setItem: (k: string, v: string) => { shared.setItem(k, v); if (k in seen) seen[k] = v; }, removeItem: (k: string) => shared.removeItem(k)}, lag(k: string) { seen = {[k]: shared.getItem(k)}; }, told() { seen = {}; }}; };
  const one = each(), two = each(), pages = [page({storage: one.storage}), page({storage: two.storage})], key = `${JIGSAW_KEY}:first`;
  return {shared, pages, saved: () => unpack(JSON.parse(required(shared.getItem(key), 'getItem result')), 'first'), lag() { one.lag(key); two.lag(key); },
    tell() { one.told(); two.told(); for (const {document} of pages) document.defaultView.dispatchEvent(Object.assign(new Event('storage'), {key})); }};
};

test('two windows that save at the same moment both end with the pieces that were kept', async () => {
  for (const begun of [true, false]) {
    const {pages, saved, lag, tell} = windows(), [one, two] = pages;
    if (begun) { await one.table.open('first'); await two.table.open('first'); lag(); assert.ok(drag(one)); const i = two.clear(), [x, y] = two.at(i); two.canvas.fire('pointerdown', x, y); two.canvas.fire('pointermove', x - 60, y + 50); two.canvas.fire('pointerup', x - 60, y + 50); }
    else { lag(); await one.table.open('first'); await two.table.open('first'); }
    assert.notDeepEqual(one.table.state, two.table.state); const {rev, state} = required(saved(), 'saved revision'); assert.deepEqual(state, two.table.state, 'the last to be written');
    tell(); assert.deepEqual(one.table.state, state, 'the other takes it up at once'); assert.deepEqual(two.table.state, state); assert.equal(required(saved(), 'saved result').rev, rev);
    for (const each of pages) { look(each); hide(each); assert.deepEqual([required(saved(), 'saved result').rev, required(saved(), 'saved result').state], [rev, state], 'and nothing is taken back by looking'); }
    for (const each of pages) { assert.ok(drag(each) || drag(each)); assert.deepEqual(required(saved(), 'saved result').state, each.table.state); }
  }
});

test('one that hears of the other in the middle of a move puts its piece down first', async () => {
  const {pages: [one, two], saved, lag, tell} = windows(); await one.table.open('first'); await two.table.open('first');
  lag(); drag(one); const i = two.clear(), [x, y] = two.at(i); two.canvas.fire('pointerdown', x, y); two.canvas.fire('pointermove', x - 60, y + 50); two.canvas.fire('pointerup', x - 60, y + 50);
  const j = one.clear(), [a, b] = one.at(j); one.canvas.fire('pointerdown', a, b); one.canvas.fire('pointermove', a + 20, b); const held = one.table.state;
  tell(); assert.deepEqual(one.table.state, held, 'never out of the hand'); one.canvas.fire('pointerup', a + 20, b); assert.deepEqual(one.table.state, two.table.state); assert.deepEqual(required(saved(), 'saved result').state, two.table.state);
});

test('a move written over by a window that had not yet heard of it, and was only being left, is saved again', async () => {
  const {pages: [one, two], saved, lag, tell} = windows(); await one.table.open('first'); await two.table.open('first');
  look(two); lag(); assert.ok(drag(one)); const {state} = one.table; hide(two); assert.notDeepEqual(required(saved(), 'saved result').state, state, 'it is gone for a moment');
  tell(); assert.deepEqual(required(saved(), 'saved result').state, state); assert.deepEqual(one.table.state, state);
});

test('hearing that another window has simply gone further changes nothing here until something is done', async () => {
  const {pages: [one, two], tell} = windows(); await one.table.open('first'); await two.table.open('first'); const {state} = one.table;
  assert.ok(drag(two)); tell(); assert.deepEqual(one.table.state, state); one.table.close(); tell(); one.table.dispose(); tell();
});

test('a newer record that cannot be read leaves the pieces on screen', async () => {
  const {table, memory, canvas, at, clear} = page();
  await table.open('first');
  memory.save = () => 'newer'; memory.load = () => null;
  const index = clear(), [x, y] = at(index);
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 30, y);
  const there = required(table.state, 'table.state').pieces[index]; canvas.fire('pointerup', x + 30, y);
  assert.deepEqual(required(table.state, 'table.state').pieces[index], there);
});

test('a browser that keeps nothing is mentioned once, and the puzzle goes on', async () => {
  const {table, canvas, at, clear, line} = page({storage: null}), nudge = () => { const index = clear(), [x, y] = at(index);
    canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 30, y); canvas.fire('pointerup', x + 30, y); };
  await table.open('first'); nudge(); table.render();
  assert.equal(line(), "This browser isn't keeping your puzzle.");
  table.render(); table.say(''); const before = table.state; nudge();
  assert.equal(line(), ''); assert.notEqual(table.state, before);
  const kept = table.state; await table.open('second'); await table.open('first');
  assert.deepEqual(table.state, kept, 'within the visit it is all still there');
});

test('a picture that will not load leaves the table as it was, and can be tried again', async () => {
  let broken = true;
  const {table, root, line, memory} = page({loadImage: async url => { if (broken && url.includes('second')) throw new Error('404'); return picture; }});
  await table.open('first');
  const {state, view} = table;
  await assert.rejects(table.open('second'), /404/);
  assert.equal(line(), "This box won't open just now.");
  assert.equal(required(table.puzzle, 'table.puzzle').id, 'first'); assert.equal(table.state, state); assert.deepEqual(table.view, view); assert.equal(memory.open, 'first'); assert.equal(root.hidden, false);
  broken = false; assert.equal(await table.open('second'), true); assert.equal(required(table.puzzle, 'table.puzzle').id, 'second'); assert.equal(memory.open, 'second');
});

test('only the last box asked for opens, and none after leaving', async () => {
  const waiting: Record<string, {yes(value: unknown): void; no(error: Error): void}> = {}, {table, root} = page({loadImage: url => url.includes('lakeside-puzzles') ? new Promise((yes, no) => { waiting[required(/v1\/(\w+)/.exec(url), 'exec result')[1]] = {yes, no}; }) : Promise.reject(new Error('no wood'))});
  const a = table.open('first'), b = table.open('second');
  waiting.second.yes(picture); assert.equal(await b, true);
  waiting.first.yes(picture); assert.equal(await a, false); assert.equal(required(table.puzzle, 'table.puzzle').id, 'second');
  const c = table.open('first'); const d = table.open('second'); waiting.first.no(new Error('late')); assert.equal(await c, false);
  waiting.second.yes(picture); await d;
  for (const leave of ['close', 'dispose'] as const) {
    const late = table.open('first'); table[leave](); waiting.first.yes(picture);
    assert.equal(await late, false); assert.equal(table.state, null); assert.equal(table.puzzle, null); assert.equal(root.hidden, true);
  }
  assert.equal(root.children.length, 0);
});

test('idle frames draw nothing', async () => {
  const {table, canvas, at, clear} = page({reducedMotion: false});
  await table.open('first');
  await new Promise(done => setTimeout(done, 5));   // the wood arrives
  table.render();
  const {draws} = canvas.context; assert.ok(draws >= COUNT);
  for (let i = 0; i < 5; i++) table.render();
  assert.equal(canvas.context.draws, draws);
  const [x, y] = at(clear()); canvas.fire('pointermove', x, y, {buttons: 0}); table.render();
  assert.equal(canvas.context.draws, draws, 'hovering draws nothing either');
  canvas.fire('pointerdown', x, y); table.render(); assert.ok(canvas.context.draws > draws);
});

test('the buttons zoom, show the whole table, turn the piece last touched and leave', async () => {
  const {table, canvas, button, at, clear, left} = page();
  await table.open('first');
  const {scale} = required(table.view, 'current view');
  button('Zoom in').click(); assert.ok(required(table.view, 'table.view').scale > scale);
  button('Zoom in').click(); button('Zoom out').click(); button('Whole table').click();
  assert.deepEqual(table.view, {x: TABLE[0] / 2, y: TABLE[1] / 2, scale: fitScale(LAPTOP)});
  const index = clear(), {turn} = required(table.state, 'table.state').pieces[index];
  assert.equal(button('Turn').hidden, true);
  canvas.fire('pointerdown', ...at(index), {pointerType: 'touch'}); assert.equal(button('Turn').hidden, true, 'not under a moving finger');
  canvas.fire('pointerup', ...at(index), {pointerType: 'touch'}); table.render(); assert.equal(button('Turn').hidden, false);
  button('Turn').click(); assert.equal(required(table.state, 'table.state').pieces[index].turn, (turn + 1) % 4);
  canvas.fire('pointerdown', ...at(index)); canvas.fire('pointerup', ...at(index)); table.render(); assert.equal(button('Turn').hidden, true, 'a mouse has its own ways');
  canvas.fire('pointerdown', ...at(index), {pointerType: 'touch', at: 9000}); canvas.fire('pointerup', ...at(index), {pointerType: 'touch', at: 9040}); table.render(); assert.equal(button('Turn').hidden, false);
  canvas.fire('pointerdown', 2, 2, {pointerType: 'touch'}); canvas.fire('pointerup', 2, 2, {pointerType: 'touch'}); table.render(); assert.equal(button('Turn').hidden, true, 'touching the table puts it away');
  button('Step back').click(); assert.deepEqual(left, [undefined], 'nothing is wrong');
});

const UNKEPT = "This browser isn't keeping your puzzle.";
test('the storage warning waits for a table that stays in view, and is given once', async () => {
  const again = page({storage: null});
  await again.table.open('first'); again.table.close(); await again.table.open('first');
  assert.equal(again.line(), UNKEPT);
  again.table.close(); await again.table.open('first'); again.table.render(); assert.notEqual(again.line(), UNKEPT);
  const other = page({storage: null});
  await other.table.open('first'); await other.table.open('second'); assert.equal(other.line(), UNKEPT);
  await other.table.open('first'); other.table.render(); assert.notEqual(other.line(), UNKEPT);
  // The first save of all is of a piece still in the hand as the table closes.
  const held = page({storage: null});
  await held.table.open('first'); const index = held.clear(), [x, y] = held.at(index);
  held.canvas.fire('pointerdown', x, y); held.canvas.fire('pointermove', x + 30, y); held.table.close();
  await held.table.open('first'); assert.equal(held.line(), UNKEPT);
});

test('a table that fails as it is put away no longer listens to the page', async () => {
  const broken = {'putting down': (it: ReturnType<typeof page>) => { it.table.putDown = () => { throw new Error('no'); }; }, 'closing': (it: ReturnType<typeof page>) => { it.table.close = () => { throw new Error('no'); }; },
    'its hands': (it: ReturnType<typeof page>) => { it.table.input.dispose = () => { throw new Error('no'); }; }, 'the boxes': (it: ReturnType<typeof page>) => { it.table.boxes.lower = () => { throw new Error('no'); }; }};
  for (const [name, spoil] of Object.entries(broken)) {
    const it = page(), {table, document, storage} = it; await table.open('first'); drag(it); look(it); spoil(it); let heard = 0; table.resize = () => { heard++; };
    document.defaultView.dispatchEvent(new Event('resize')); assert.equal(heard, 1, 'it did listen');
    assert.throws(() => table.dispose(), /no/, name); const {writes} = required(storage, 'storage');
    document.defaultView.dispatchEvent(new Event('resize')); assert.equal(heard, 1, name); hide(it); document.defaultView.dispatchEvent(new Event('pagehide')); assert.equal(required(storage, 'storage').writes, writes, name);
    const key = Object.assign(new Event('keydown', {cancelable: true}), {key: 'Enter', repeat: true}); Object.defineProperty(key, 'target', {value: it.canvas}); document.dispatchEvent(key); assert.equal(key.defaultPrevented, false, name);
    assert.equal(it.root.children.length, 0, name);
  }
});

// ——— When the graphics memory goes ———

const lose = (canvas: ReturnType<typeof page>["canvas"]) => { canvas.fire('contextlost', 0, 0); canvas.fire('contextrestored', 0, 0); };
test('a wiped canvas is painted again from the picture, whichever one it was', async () => {
  // The visible one; then one that only this module ever sees, with nothing said by the visible one.
  for (const which of [(it: ReturnType<typeof page>) => it.canvas, (it: ReturnType<typeof page>) => it.made.findLast(c => c !== it.canvas && c.context?.draws)]) {
    const it = page(), {table, canvas, made} = it;
    await table.open('first'); await new Promise(done => setTimeout(done, 5)); table.render();
    const {state, view} = table, count = made.length, {draws} = canvas.context;
    lose(required(which(it), 'canvas')); table.render();
    assert.ok(made.length >= count + 5, 'new sheets, shadows and wood'); assert.ok(canvas.context.draws >= draws + COUNT);
    assert.equal(table.state, state); assert.deepEqual(table.view, view);
    const settled = [made.length, canvas.context.draws]; table.render(); assert.deepEqual([made.length, canvas.context.draws], settled, 'once');
  }
});

test('losing the canvases mid-drag leaves the piece in the hand', async () => {
  const {table, canvas, at, clear, made, root} = page();
  await table.open('first'); const index = clear(), [x, y] = at(index);
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 30, y + 10); table.render();
  const {length} = made; canvas.fire('contextlost', 0, 0); canvas.fire('pointermove', x + 40, y + 10); canvas.fire('contextrestored', 0, 0); table.render();
  assert.ok(made.length > length); near(at(index), [x + 40, y + 10], .1); assert.equal(root.hidden, false);
  canvas.fire('pointermove', x + 50, y + 20); near(at(index), [x + 50, y + 20], .1);
  canvas.fire('pointerup', x + 50, y + 20); assert.equal(required(table.state, 'table.state').order.at(-1), index);
});

test('coming back to the page finds sheets that were wiped without a word', async () => {
  const {table, canvas, document, made} = page(), away = (hidden: boolean) => { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); };
  await table.open('first'); await new Promise(done => setTimeout(done, 5)); table.render();
  let {length} = made; const {draws} = canvas.context;
  away(true); away(false); table.render();
  assert.ok(made.length <= length + 1, 'nothing rebuilt when all is well'); assert.ok(canvas.context.draws > draws, 'but drawn again');
  ({length} = made); for (const sheet of made) if (sheet !== canvas) sheet.wiped = true;
  away(true); away(false); table.render(); assert.ok(made.length >= length + 5);
});

test('if it cannot be painted again, the pieces are saved and the visitor is stood up', async t => {
  let now = 1000; t.mock.method(performance, 'now', () => now);
  const {table, canvas, document, at, clear, left, record} = page();
  await table.open('first'); const index = clear(), [x, y] = at(index);
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 30, y); table.render();
  const there = required(table.state, 'table.state').pieces[index]; document.createElement = () => { throw new Error('no memory'); };
  lose(canvas);
  table.render(); assert.equal(left.length, 0, 'it is given a little while');
  for (let i = 0; i < 40; i++) { now += 250; table.render(); }
  assert.equal(left.length, 1); assert.ok(left[0] instanceof Error, 'and says why'); assert.deepEqual(required(record('first'), 'record result').state.pieces[index], there);
});

test('wood arriving under a held piece is seen, and none arrives after leaving', async () => {
  const grain: ((image: typeof picture) => void)[] = [], loadImage = async (url: string) => url.includes('wood') ? new Promise<typeof picture>(done => grain.push(done)) : picture, {table, canvas, at, clear, made} = page({loadImage});
  await table.open('first'); const index = clear(), [x, y] = at(index);
  canvas.fire('pointerdown', x, y); table.render(); const still = required(made.at(-1), 'still'), {draws} = still.context;
  assert.ok(draws > COUNT);
  grain[0](picture); await new Promise(done => setTimeout(done, 5)); table.render(); assert.ok(still.context.draws >= draws + COUNT, 'the resting table is drawn again on it');
  canvas.fire('pointerup', x, y);
  for (const leave of ['close', 'dispose'] as const) {
    table.close(); await table.open('first'); table[leave](); const {length} = made;
    required(grain.at(-1), 'at result')(picture); await new Promise(done => setTimeout(done, 5)); assert.equal(made.length, length);
  }
});

test('nothing large is kept while the table is put away', async () => {
  const {table, canvas} = page();
  await table.open('first'); table.render(); assert.equal(canvas.width, LAPTOP.width);
  table.close(); assert.deepEqual([canvas.width, canvas.height], [0, 0]);
  await table.open('first'); table.render(); assert.equal(canvas.width, LAPTOP.width);
});

// ——— Coming from the desk in the room ———

test('it comes nearer from the whole table and goes back to it, and the view that is kept never changes', async t => {
  const view = {x: 40000, y: 20000, scale: 2}, state = tipOut(9);
  const it = page({reducedMotion: false, size: PHONE, storage: store({[`${JIGSAW_KEY}:first`]: JSON.stringify(pack('first', state, {rev: 1, view, done: null})), [JIGSAW_KEY]: JSON.stringify({version: 1, open: 'first'})})}), {table, canvas} = it;
  let clock = performance.now(); t.mock.method(performance, 'now', () => clock);
  // Where the pieces at the bottom and the top of the pile are drawn.
  const g = canvas.getContext('2d'), order = state.order, seen = () => { const at: number[][] = []; g.translate = (x: number, y: number) => at.push([x, y]); clock += 1; table.render(); return at; };
  const lies = (at: number[][], from: import('../shared/jigsaw.ts').PuzzleView) => { const screen = PHONE, [x, y] = toScreen(from, screen, [state.pieces[order[0]].x, state.pieces[order[0]].y]); assert.ok(at.some(p => Math.hypot(p[0] - x, p[1] - y) < 8), `the first piece is not at ${x},${y}`); };
  await table.begin({whole: true});
  assert.equal(table.arrived, false); lies(seen(), wholeTable(PHONE)); assert.deepEqual(table.view, view);
  assert.ok(table.approach() > 0); assert.equal(table.approach(), 0, 'once is enough');
  clock += 100; seen(); assert.equal(table.arrived, false); assert.deepEqual(table.view, view);
  clock += 400; seen(); assert.equal(table.arrived, true);
  const index = it.clear(), [x, y] = it.at(index);
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 30, y); const there = {...required(table.state, 'table.state').pieces[index]}, wait = table.withdraw();
  assert.ok(wait > 0); assert.deepEqual([required(it.record('first'), 'record result').state.pieces[index].x, required(it.record('first'), 'record result').state.pieces[index].y], [there.x, there.y], 'put down and saved at once');
  clock += wait; const back = seen(); lies(back, wholeTable(PHONE)); assert.equal(table.arrived, false); assert.deepEqual(required(it.record('first'), 'record result').view, view);
  table.close(); await table.begin(); assert.equal(table.arrived, true, 'without the room it is simply there');
  const still = page(); await still.table.begin({whole: true}); assert.equal(still.table.arrived, true); assert.equal(still.table.withdraw(), 0, 'reduced motion');
});
