import {required} from '../shared/guards.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CUT, COLS, ROWS, COUNT, PIECE, TABLE, SNAP, TILT, LID_CORNER, cutEdges, outline, tipOut, groupOf, move, turn, settle, raise, putDown, isComplete, straighten, tiltOf } from '../shared/jigsaw.ts';

const [W, H] = PIECE;
const all = [...Array(COUNT).keys()];
const colOf = (i: number) => i % COLS, rowOf = (i: number) => Math.floor(i / COLS);
const spin = ([x, y]: readonly number[], k: number): number[] => k ? spin([0 - y, x], k - 1) : [x, y];
const homeOffset = (from: number, to: number, k: number = 0) => spin([(colOf(to) - colOf(from)) * W, (rowOf(to) - rowOf(from)) * H], k);
const offset = (state: ReturnType<typeof tipOut>, from: number, to: number) => [state.pieces[to].x - state.pieces[from].x, state.pieces[to].y - state.pieces[from].y];

// Every piece loose on a wide grid, so that nothing is within reach of a true neighbour.
const apart = () => ({ order: [...all], pieces: all.map(i => ({ x: 2500 + colOf(i) * 5000, y: 2500 + rowOf(i) * 5000, turn: 0, group: i })) });
function place(state: ReturnType<typeof tipOut>, index: number, x: number, y: number, k: number = 0) { state.pieces[index] = { x, y, turn: k, group: index }; return state; }
// Joins the listed pieces exactly, with the first one at [x, y].
function assemble(state: ReturnType<typeof tipOut>, indices: readonly number[], x: number, y: number, k: number = 0) {
  const group = Math.min(...indices);
  for (const i of indices) { const [dx, dy] = homeOffset(indices[0], i, k); state.pieces[i] = { x: x + dx, y: y + dy, turn: k, group }; }
  return state;
}
function assertOnTable(state: ReturnType<typeof tipOut>, indices: readonly number[]) {
  for (const i of indices) {
    const p = state.pieces[i], [w, h] = p.turn % 2 ? [H, W] : [W, H];
    assert.ok(p.x - w / 2 >= 0 && p.x + w / 2 <= TABLE[0] && p.y - h / 2 >= 0 && p.y + h / 2 <= TABLE[1], `piece ${i} at ${p.x},${p.y} leaves the table`);
  }
}
const freeze = <T>(value: T): T => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };

test('the constants are those of the design', () => {
  assert.deepEqual([CUT, COLS, ROWS, COUNT, SNAP, TILT], [1, 20, 10, 200, 600, 7]);
  assert.deepEqual([PIECE, TABLE, LID_CORNER], [[3000, 3375], [120000, 66000], [26000, 17000]]);
});

test('the cut is fixed for a seed', () => {
  const hash = (seed: number) => createHash('sha256').update(JSON.stringify(cutEdges(seed))).digest('hex');
  assert.equal(hash(1041), '99b916c1ddf56ddcf57f5e70bebda1266c2007b5c85baa2ecc4a519fb7e9e3f3');
  assert.notEqual(hash(1042), hash(1041));
});

test('the piece shapes are fixed for a seed', () => {
  const cut = cutEdges(1041), shapes = JSON.stringify(all.map(i => outline(cut, i)));
  assert.equal(createHash('sha256').update(shapes).digest('hex'), 'd02d2a7af27ea8af08f50dd86a512ea24aaad4e4213e81e7603b47c03f433330');
});

test('the cut has one varied tab for every inner edge', () => {
  const { across, down } = cutEdges(1041);
  assert.deepEqual([across.length, across[0].length, down.length, down[0].length], [11, 20, 10, 21]);
  const inner = [...across.slice(1, -1).flat(), ...down.flatMap(row => row.slice(1, -1))];
  assert.ok(across[0].every(e => e === null) && across[10].every(e => e === null));
  assert.ok(down.every(row => row[0] === null && row[20] === null));
  for (const e of inner) {
    assert.ok(Math.abs(required(e, 'e').sign) === 1 && Math.abs(required(e, 'e').b) <= .05 && [required(e, 'e').a, required(e, 'e').c, required(e, 'e').d, required(e, 'e').e].every(v => Math.abs(v) <= .04));
  }
  assert.deepEqual([...new Set(inner.map(e => required(e, 'e').sign))].sort(), [-1, 1]);
});

test('neighbours share one edge', () => {
  const cut = cutEdges(1041), shapes = all.map(i => outline(cut, i));
  // The four sides in outline order (top, right, bottom, left); a straight side is one triple, a tabbed one is three.
  const sides = (index: number) => {
    const c = colOf(index), r = rowOf(index);
    const edges = [cut.across[r][c], cut.down[r][c + 1], cut.across[r + 1][c], cut.down[r][c]];
    let at = 0;
    const list = edges.map(edge => { const n = edge ? 9 : 3, side = shapes[index].slice(at, at + n + 1); at += n; return { edge, side }; });
    assert.equal(shapes[index].length, at + 1);
    return list;
  };
  const same = (one: readonly (readonly number[])[], other: readonly (readonly number[])[]) => one.forEach(([x, y], n) => assert.ok(Math.abs(x - other[n][0]) < 1e-6 && Math.abs(y - other[n][1]) < 1e-6));
  const shared = (a: number, sideA: number, b: number, sideB: number, [dx, dy]: readonly number[]) => {
    const one = sides(a)[sideA].side, other = sides(b)[sideB].side.map(([x, y]) => [x + dx, y + dy]).reverse();
    assert.equal(one.length, 10);
    assert.equal(other.length, 10);
    same(one, other);
  };
  const corners = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]];
  for (const i of all) {
    if (colOf(i) < COLS - 1) shared(i, 1, i + 1, 3, [W, 0]);
    if (rowOf(i) < ROWS - 1) shared(i, 2, i + COLS, 0, [0, H]);
    sides(i).forEach(({ edge, side }, n) => {
      same([side[0], required(side.at(-1), 'edge end')], [corners[n], corners[(n + 1) % 4]]);
      if (edge) return;
      const axis = n % 2 ? 0 : 1;
      assert.ok(side.every(point => point[axis] === corners[n][axis]));
    });
  }
  // A positive sign bulges toward +y on a horizontal edge and +x on a vertical one.
  const { sign, c } = required(cut.across[1][0], 'edge');
  assert.ok(Math.abs(sides(0)[2].side[5][1] - (H / 2 + sign * (.3 + c) * 2850)) < 1e-6);
  const v = required(cut.down[0][1], 'v');
  assert.ok(Math.abs(sides(0)[1].side[4][0] - (W / 2 + v.sign * (.3 + v.c) * 2850)) < 1e-6);
});

test('tipping out buries nothing', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const { order, pieces } = tipOut(seed);
    assert.deepEqual([...order].sort((a, b) => a - b), all);
    assert.equal(pieces.length, COUNT);
    for (const [i, p] of pieces.entries()) {
      assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y));
      assert.equal(p.group, i);
      assert.ok(p.x >= 2200 && p.x <= TABLE[0] - 2200 && p.y >= 2200 && p.y <= TABLE[1] - 2200);
      assert.ok(!(p.x > TABLE[0] - LID_CORNER[0] && p.y < LID_CORNER[1]), `seed ${seed} piece ${i} is under the lid`);
      for (let j = 0; j < i; j++) assert.ok((p.x - pieces[j].x) ** 2 + (p.y - pieces[j].y) ** 2 >= 3600 ** 2);
    }
    assert.deepEqual([...new Set(pieces.map(p => p.turn))].sort(), [0, 1, 2, 3]);
  }
  assert.notDeepEqual(tipOut(1).pieces, tipOut(2).pieces);
  assert.notDeepEqual(tipOut(1).order, tipOut(2).order);
  assert.notDeepEqual(tipOut(1).order, all);
  assert.deepEqual(tipOut(7), tipOut(7));
});

test('a true neighbour within reach joins', () => {
  for (let k = 0; k < 4; k++) for (const held of [0, 1]) {
    for (const [dx, dy] of [[599, 0], [600, 0], [0, -599], [360, 480]]) {
      const state = place(place(apart(), 0, 60000, 60000, k), 1, 60000 + spin([W + dx, dy], k)[0], 60000 + spin([W + dx, dy], k)[1], k);
      const result = settle(state, held);
      assert.equal(result.joined, 1);
      assert.deepEqual(offset(result.state, 0, 1), spin([W, 0], k));
      assert.deepEqual(groupOf(result.state, 1), [0, 1]);
      assert.deepEqual(result.state.pieces[1 - held], { ...state.pieces[1 - held], group: 0 });
    }
    for (const [dx, dy] of [[601, 0], [0, 601], [425, 425]]) {
      const [x, y] = spin([W + dx, dy], k);
      const state = place(place(apart(), 0, 60000, 60000, k), 1, 60000 + x, 60000 + y, k);
      const result = settle(state, held);
      assert.equal(result.joined, 0);
      assert.deepEqual(result.state, state);
    }
  }
});

test('only true neighbours at the same turn join', () => {
  const strangers = place(place(apart(), 0, 60000, 60000), 2, 60000 + W, 60000);
  assert.equal(settle(strangers, 0).joined, 0);
  const twisted = place(place(apart(), 0, 60000, 60000), 1, 60000 + W, 60000, 1);
  assert.equal(settle(twisted, 0).joined, 0);
  assert.equal(settle(twisted, 1).joined, 0);
});

test('one drop closes several gaps', () => {
  const state = place(apart(), 21, 60000, 58000);
  const errors = { 1: [100, 0], 20: [0, 200], 22: [-150, 0], 41: [0, -250] };
  for (const [i, [ex, ey]] of Object.entries(errors)) {
    const [dx, dy] = homeOffset(21, +i);
    place(state, +i, 60000 + dx + ex, 58000 + dy + ey);
  }
  const result = settle(state, 21);
  assert.equal(result.joined, 4);
  assert.deepEqual(groupOf(result.state, 21), [1, 20, 21, 22, 41]);
  assert.ok(groupOf(result.state, 21).every(i => result.state.pieces[i].group === 1));
  for (const i of [1, 20, 22, 41]) assert.deepEqual(offset(result.state, 21, i), homeOffset(21, i));
  // The held piece went to its nearest neighbour, and the rest came to meet them.
  assert.deepEqual(result.state.pieces[1], { ...state.pieces[1], group: 1 });
});

test('a neighbour of a piece joined in the same drop joins too', () => {
  // Piece 2 belongs beside piece 1 and is no neighbour of piece 0.
  const state = place(place(place(apart(), 0, 60000, 60000), 1, 60000 + W + 100, 60000), 2, 60000 + 2 * W - 200, 60000);
  const result = settle(state, 0);
  assert.equal(result.joined, 2);
  assert.deepEqual(groupOf(result.state, 0), [0, 1, 2]);
  for (const i of [1, 2]) assert.deepEqual(offset(result.state, 0, i), homeOffset(0, i));
});

test('a join that the edge of the table brings within reach is made at once', () => {
  // Joining 0 and 1 slides them 1500 onto the table, exactly to where piece 2 is waiting.
  const state = place(place(place(apart(), 0, 0, 60000), 1, W, 60000), 2, 2 * W + 1500, 60000);
  const result = settle(state, 1);
  assert.equal(result.joined, 2);
  assert.deepEqual(groupOf(result.state, 1), [0, 1, 2]);
  assertOnTable(result.state, [0, 1, 2]);
  for (const i of [1, 2]) assert.deepEqual(offset(result.state, 0, i), homeOffset(0, i));
  assert.equal(settle(result.state, 1).joined, 0);
});

test('a group moves and turns as one', () => {
  const state = assemble(apart(), [21, 22, 41], 60000, 58000);
  const moved = move(state, 22, -1000.4, -2000.6);
  for (const i of [21, 22, 41]) assert.deepEqual(moved.pieces[i], { ...state.pieces[i], x: state.pieces[i].x - 1000, y: state.pieces[i].y - 2001 });
  assert.deepEqual(moved.pieces[0], state.pieces[0]);
  let turned = moved;
  for (const [n, direction] of [1, 1, -1, 1, 1, 1].entries()) {
    turned = turn(turned, 22, direction);
    const k = turned.pieces[22].turn;
    assert.equal(k, [1, 2, 1, 2, 3, 0][n]);
    assert.deepEqual([turned.pieces[22].x, turned.pieces[22].y], [moved.pieces[22].x, moved.pieces[22].y]);
    for (const i of [21, 41]) {
      assert.equal(turned.pieces[i].turn, k);
      assert.deepEqual(offset(turned, 22, i), homeOffset(22, i, k));
    }
  }
  assert.equal(turn(state, 0, -1).pieces[0].turn, 3);
});

test('a group stays on the table', () => {
  const row = all.slice(0, COLS);
  for (const [x, y] of [[0, 0], [TABLE[0], TABLE[1]], [0, TABLE[1]], [TABLE[0], 0]]) {
    let state = move(assemble(apart(), row, 1500, 1688), 0, x - 1500, y - 1688);
    assertOnTable(state, row);
    for (const direction of [1, 1, 1, 1, -1, -1, -1, -1]) {
      for (const held of [0, 19]) assertOnTable(turn(state, held, direction), row);
      state = turn(state, 19, direction);
      state = move(state, 19, x ? 1e9 : -1e9, y ? 1e9 : -1e9);
      assertOnTable(state, row);
      for (const i of row) assert.deepEqual(offset(state, 0, i), homeOffset(0, i, state.pieces[0].turn));
    }
    let picture = move(assemble(apart(), all, 31500, 17813), 0, x, y);
    assertOnTable(picture, all);
    for (const direction of [1, 1, 1, -1]) { picture = move(turn(picture, 199, direction), 0, x - 60000, y - 33000); assertOnTable(picture, all); }
  }
  // A loose piece may hang over the edge as far as its centre.
  const loose = move(apart(), 5, -1e9, -1e9);
  assert.deepEqual([loose.pieces[5].x, loose.pieces[5].y], [0, 0]);
  const far = move(apart(), 5, 1e9, 1e9);
  assert.deepEqual([far.pieces[5].x, far.pieces[5].y], TABLE);
  // Joining at the edge brings the new group wholly on.
  const joined = settle(place(place(apart(), 0, 0, TABLE[1]), 1, W, TABLE[1]), 1);
  assert.equal(joined.joined, 1);
  assertOnTable(joined.state, [0, 1]);
  assert.deepEqual(offset(joined.state, 0, 1), [W, 0]);
});

test('a picture finished sideways is complete', () => {
  let state = { order: [...all], pieces: all.map(i => ({ x: 60000, y: 33000, turn: 1, group: i })) };
  for (const i of all) { const [dx, dy] = homeOffset(0, i, 1); Object.assign(state.pieces[i], { x: 70000 + dx, y: 3000 + dy }); }
  assert.equal(isComplete(state), false);
  assert.equal(straighten(state), state);
  for (const i of all.slice(1)) state = settle(state, i).state;
  assert.equal(isComplete(state), true);
  assertOnTable(state, all);
  const upright = straighten(state);
  assert.equal(isComplete(upright), true);
  assert.deepEqual(upright.order, state.order);
  assert.ok(upright.pieces.every(p => p.turn === 0 && Number.isInteger(p.x) && Number.isInteger(p.y)));
  for (const i of all) assert.deepEqual(offset(upright, 0, i), homeOffset(0, i));
  const xs = upright.pieces.map(p => p.x), ys = upright.pieces.map(p => p.y);
  assert.equal((Math.min(...xs) + Math.max(...xs)) / 2, TABLE[0] / 2);
  assert.ok(Math.abs((Math.min(...ys) + Math.max(...ys)) / 2 - TABLE[1] / 2) <= .5);
});

test('loose pieces are never lost under a group', () => {
  for (let k = 0; k < 4; k++) {
    const group = [0, 1, 20];
    const state = assemble(apart(), group, 60000, 58000, k);
    const [ax, ay] = spin([W + 1400, 1600], k), [bx, by] = spin([W + 1600, 0], k);
    place(state, 100, 60000 + ax, 58000 + ay); // inside piece 1's cell, near a corner
    place(state, 101, 60000 + bx, 58000 + by); // just beyond it
    for (const result of [putDown(state, 20), putDown(state, 1)]) {
      const { order } = result.state;
      assert.equal(result.joined, 0);
      assert.deepEqual(order.slice(-4), [0, 1, 20, 100]);
      assert.ok(order.indexOf(101) < order.indexOf(0));
      assert.equal(order.length, COUNT);
    }
    // A loose piece put down goes on top and lifts nothing.
    assert.equal(putDown(state, 101).state.order.at(-1), 101);
    assert.equal(putDown(place(apart(), 100, 2500, 2500), 0).state.order.at(-1), 0);
  }
  // A join on the way down raises the whole of the new group.
  const joining = place(place(apart(), 0, 60000, 60000), 1, 60000 + W + 100, 60000);
  const { state, joined } = putDown(joining, 1);
  assert.equal(joined, 1);
  assert.deepEqual(state.order.slice(-2), [0, 1]);
});

test('raising puts a group on top and keeps its own order', () => {
  const state = assemble(apart(), [5, 6, 7], 60000, 58000);
  state.order = [6, ...state.order.filter(i => i !== 6)];
  const raised = raise(state, 7);
  assert.deepEqual(raised.order.slice(-3), [6, 5, 7]);
  assert.deepEqual(raised.order.slice(0, -3), all.filter(i => i < 5 || i > 7));
  assert.equal(raised.pieces, state.pieces);
});

test('every start can be solved', () => {
  for (let seed = 1; seed <= 5; seed++) {
    let state = tipOut(seed);
    const upright = (i: number) => { while (state.pieces[i].turn) state = turn(state, i, 1); };
    const moveTo = (i: number, x: number, y: number) => { state = move(state, i, x - state.pieces[i].x, y - state.pieces[i].y); };
    upright(0);
    moveTo(0, 31500, 17813);
    for (const i of all.slice(1)) {
      if (state.pieces[i].group === 0) continue;
      upright(i);
      const beside = colOf(i) ? i - 1 : i - COLS, [dx, dy] = homeOffset(beside, i);
      moveTo(i, state.pieces[beside].x + dx, state.pieces[beside].y + dy);
      state = putDown(state, i).state;
      assert.equal(state.pieces[i].group, 0);
    }
    assert.equal(isComplete(state), true);
  }
});

test('inputs are not changed', () => {
  const state = assemble(apart(), [0, 1], 60000, 60000);
  place(state, 2, 60000 + 2 * W + 50, 60000);
  freeze(state);
  const before = JSON.stringify(state);
  groupOf(state, 0);
  move(state, 0, 100, 100);
  turn(state, 1, 1);
  assert.equal(settle(state, 2).joined, 1);
  raise(state, 0);
  putDown(state, 2);
  isComplete(state);
  straighten(freeze(assemble(apart(), all, 31500, 17813, 2)));
  assert.equal(JSON.stringify(state), before);
  const cut = freeze(cutEdges(1));
  outline(cut, 21);
});

test('the tilt is fixed, small and varied', () => {
  const tilts = all.map(tiltOf);
  assert.deepEqual(all.map(tiltOf), tilts);
  assert.ok(tilts.every(t => Math.abs(t) <= TILT));
  assert.ok(Math.min(...tilts) < -5 && Math.max(...tilts) > 5);
  assert.ok(new Set(tilts).size > 150);
});
