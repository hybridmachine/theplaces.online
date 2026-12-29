import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING as D, doorPosition} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {THRESHOLD as T, doorOutward, insidePose, outsidePose} from '../shared/threshold.ts';
import {createPassage} from '../public/space/passage.ts';

const door = doorPosition(S, D), out = doorOutward(S), facing = Math.atan2(-out[0], -out[1]);
const yard = (m: number) => ({place: 'yard', position: [door[0] + out[0] * m, door[1] + out[1] * m], yaw: facing, pitch: 0});
// Once moved, the visitor is where the passage put them, as the view would have it.
const run = (p: ReturnType<typeof createPassage>, state: import('../shared/walker.ts').Pose, input: object, from: number, to: number, opts: {ready:boolean; oakReady?:boolean} = {ready: true}) => { let last; const moves = []; for (let t = from; t <= to + 1e-9; t += 1 / 30) { last = p.frame(state, input, t, opts); if (last.move) { moves.push(last.move); state = last.move; } } return {last, moves}; };
const make = (motion = true) => createPassage({space: S, dressing: D, interior: I, motion: () => motion});

test('the door eases open for a visitor at it and shut again when they leave', () => {
  const p = make(); assert.equal(p.frame(yard(5), {forward: 0}, 0, {ready: true}).door, 0);
  const mid = required(run(p, yard(1.2), {forward: 0}, 0, T.swingSeconds / 2).last, 'fixture').door; assert.ok(mid > .1 && mid < .9);
  assert.equal(required(run(p, yard(1.2), {forward: 0}, T.swingSeconds / 2, 2).last, 'fixture').door, 1);
  assert.equal(required(run(p, yard(5), {forward: 0}, 2, 4).last, 'fixture').door, 0);
});
test('walking in fades out, moves the visitor once at black, and fades in', () => {
  const p = make(); run(p, yard(.6), {forward: 0}, 0, 2);
  const {last, moves} = run(p, yard(.6), {forward: 1}, 2, 2 + T.fadeSeconds + .1);
  assert.deepEqual(moves, [insidePose(I)]); assert.equal(required(last, 'last').veil, 0); assert.ok(!p.busy);
});
test('standing at the open door, or reaching it before it has opened, does not carry the visitor in', () => {
  const p = make(); assert.deepEqual(run(p, yard(.6), {forward: 0}, 0, 3).moves, []);
  const q = make(); assert.equal(q.frame(yard(.6), {forward: 1}, 0, {ready: true}).move, null);
});
test('an interior that is not ready keeps the visitor in the yard', () => {
  const p = make(); assert.deepEqual(run(p, yard(.6), {forward: 1}, 0, 3, {ready: false}).moves, []);
});
test('walking out through the hall doorway sets the visitor outside, facing out', () => {
  const p = make(), inDoor = {place: 'cabin', floor: 0, position: [9, .4], yaw: Math.PI, pitch: 0};
  assert.deepEqual(run(p, inDoor, {forward: 1}, 0, 1).moves, [outsidePose(S, D)]);
});
test('without motion the crossing is a cut: no veil, moved at once', () => {
  const p = make(false); run(p, yard(.6), {forward: 0}, 0, 2);
  const f = p.frame(yard(.6), {forward: 1}, 2.1, {ready: true}); assert.equal(f.veil, 0); assert.deepEqual(f.move, insidePose(I));
});
test('send carries the visitor to any pose through the same fade', () => {
  const p = make(), home = {place: 'yard', ...S.arrival};
  p.send(home); assert.ok(p.busy);
  assert.deepEqual(run(p, {place: 'cabin', floor: 1, position: [3, 9], yaw: 0, pitch: 0}, {forward: 0}, 0, 1).moves, [home]);
});
test('turning motion off part-way through a crossing moves the visitor only once', () => {
  let motion = true; const p = createPassage({space: S, dressing: D, interior: I, motion: () => motion});
  run(p, yard(.6), {forward: 0}, 0, 2);
  const first = run(p, yard(.6), {forward: 1}, 2, 2 + T.fadeSeconds / 2 + .05);
  assert.equal(first.moves.length, 1, 'moved at black'); assert.ok(p.busy, 'still fading in');
  motion = false;
  const rest = run(p, insidePose(I), {forward: 0}, 2 + T.fadeSeconds / 2 + .05 + 1 / 30, 4);
  assert.deepEqual(rest.moves, []); assert.ok(!p.busy); assert.equal(required(rest.last, 'rest.last').veil, 0);
});
test('a fade asked for aboard carries the visitor once', () => {
  const p = make(), aloft = {place: 'ship', surface: 'lookout', position: [15.72, 0], yaw: 0, pitch: 0};
  p.send({place: 'yard', ...S.arrival});
  const veils: number[] = []; let state: import('../shared/walker.ts').Pose = aloft, moves = 0;
  for (let t = 0; t <= T.fadeSeconds + .1; t += 1 / 30) {
    const f = p.frame(state, {forward: 0}, t, {ready: true}); veils.push(f.veil);
    if (f.move) { state = f.move; moves++; assert.equal(f.veil, 1); }
  }
  const black = veils.indexOf(1);
  assert.equal(moves, 1); assert.equal(state.place, 'yard'); assert.ok(black > 1);
  assert.ok(veils.slice(0, black).every((v, i) => !i || v > veils[i - 1]), 'it darkens');
  assert.equal(veils.at(-1), 0); assert.ok(!p.busy);
});
test('a position aboard never opens the cottage door', () => {
  const p = make(), {last, moves} = run(p, {...yard(.6), place: 'ship', surface: 'weather'}, {forward: 1}, 0, 3);
  assert.equal(required(last, 'last').door, 0); assert.deepEqual(moves, []);
});
test('a crossing can be sent back to where it began, until it has moved the visitor', () => {
  const p = make(), here = yard(5), fade = p.send(insidePose(I));
  run(p, here, {forward: 0}, 0, .1);
  assert.equal(fade.divert(here), true); assert.equal(fade.over, false);
  assert.deepEqual(run(p, here, {forward: 0}, .1 + 1 / 30, 1).moves, [here]); assert.ok(!p.busy);
  assert.equal(fade.over, true); assert.equal(fade.divert(here), false, 'it has ended');
  const next = p.send(insidePose(I)); assert.equal(fade.over, true); assert.equal(fade.divert(here), false, 'and the next is not its own');
  const {moves} = run(p, here, {forward: 0}, 2, 2 + T.fadeSeconds / 2 + .05);
  assert.equal(moves.length, 1); assert.equal(next.divert(here), false, 'too late');
});
// The veil of each frame from the one that moves the visitor on, when that frame takes `slow` seconds to draw.
const arriving = (p: ReturnType<typeof createPassage>, slow: number) => {
  let state: import('../shared/walker.ts').Pose = yard(5), t = 0, moves = 0;
  const veils: number[] = [];
  for (let i = 0; i < 60; i++) {
    const f = p.frame(state, {forward: 0}, t, {ready: true});
    if (f.move) { state = f.move; moves++; }
    if (moves) veils.push(+f.veil.toFixed(6));
    t += f.move ? slow : 1 / 30;
  }
  assert.equal(moves, 1); assert.ok(!p.busy);
  return veils;
};
test('a journey whose first view is slow to draw still fades in, over the whole of its time', () => {
  const p = make(); p.send(insidePose(I), {afterFirstDraw: true});
  const veils = arriving(p, .5), partly = veils.filter(v => v > 0 && v < 1);
  assert.deepEqual(veils.slice(0, 2), [1, 1], 'dark until it has been drawn');
  assert.equal(partly.length, 8); assert.ok(partly.every((v, i) => !i || v < partly[i - 1])); assert.equal(veils.at(-1), 0);
  p.send(yard(5), {afterFirstDraw: true}); assert.deepEqual(arriving(p, 30).slice(0, 3), [1, 1, .888889], 'nor is a hidden page any different');
});
test('a door fades as it always has, however slow the first view', () => {
  for (const [slow, expected] of [[.5, [1, 0]], [.2, [1, .333333, .222222, .111111, 0]], [1 / 30, [1, .888889, .777778, .666667, .555556, .444444, .333333, .222222, .111111, 0]]] as const) {
    const p = make(); p.send(insidePose(I));
    assert.deepEqual(arriving(p, slow).slice(0, expected.length), expected, String(slow));
  }
});
test('a journey can still be turned back, and is still a cut without motion, even turned off while it is dark', () => {
  const p = make(), fade = p.send(insidePose(I), {afterFirstDraw: true}); run(p, yard(5), {forward: 0}, 0, .1);
  assert.equal(fade.divert(yard(5)), true); const {moves} = run(p, yard(5), {forward: 0}, .1 + 1 / 30, .1 + T.fadeSeconds / 2);
  assert.deepEqual(moves, [yard(5)]); assert.equal(fade.divert(insidePose(I)), false, 'too late, though the fade in has not begun');
  const cut = make(false); cut.send(insidePose(I), {afterFirstDraw: true});
  assert.deepEqual(cut.frame(yard(5), {forward: 0}, 0, {ready: true}), {door: 0, oakDoor: 0, veil: 0, move: insidePose(I)}); assert.ok(!cut.busy);
  let motion = true; const q = createPassage({space: S, dressing: D, interior: I, motion: () => motion}); q.send(insidePose(I), {afterFirstDraw: true});
  let moved = 0, t = 0; for (; !moved; t += 1 / 30) if (q.frame(yard(5), {forward: 0}, t, {ready: true}).move) moved++;
  motion = false; const f = q.frame(insidePose(I), {forward: 0}, t, {ready: true}); assert.equal(f.move, null); assert.equal(f.veil, 0); assert.ok(!q.busy);
});
