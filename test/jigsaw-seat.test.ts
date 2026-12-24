import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {LOOKING, PHASES, Seat, framePose, leanPose, seatPose} from '../public/space/jigsaw/seat.ts';
import {toScreen, wholeTable} from '../public/space/jigsaw/table-view.ts';
import {TABLE} from '../shared/jigsaw.ts';
import {DESK_AREA, FRAME_CENTRE, PUZZLES} from '../shared/lakeside-puzzles.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {validInterior} from '../shared/interior.ts';
import {KINDS, footprint} from '../shared/furniture.ts';

const WIDE = 16 / 9, ASPECTS = [WIDE, 4 / 3, 390 / 844], END = Object.values(PHASES).reduce((a, b) => a + b);
const from = () => ({eye: [14.9, 1.3, 1.6], yaw: 5.9, pitch: -.12, fov: 67});
const near = (actual: number, expected: number, message: string, tolerance: number = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected}`);
const samePose = (a: ReturnType<typeof from>, b: ReturnType<typeof from>, message: string, tolerance?: number) => [...a.eye, a.yaw, a.pitch, a.fov].forEach((v, i) => near(v, [...b.eye, b.yaw, b.pitch, b.fov][i], message, tolerance));
// Where a camera there sees a point, in px on the screen: yaw clockwise from +d as seen from above, pitch up, fov upright.
function seen({eye, yaw, pitch, fov}: ReturnType<typeof from>, p: readonly number[], {width, height}: {width:number; height:number}) {
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)], r = p.map((v, i) => v - eye[i]);
  const dot = (q: readonly number[]) => q.reduce((sum, v, i) => sum + v * r[i], 0), k = height / 2 / Math.tan(fov * Math.PI / 360) / dot([sy * cp, cy * cp, sp]);
  return [width / 2 + dot([cy, -sy, 0]) * k, height / 2 - dot([-sy * sp, -cy * sp, cp]) * k];
}

test('the desk is widened and cleared for a puzzle, and the room still passes its rules', () => {
  assert.deepEqual(KINDS.desk.size, [1.8, .7]); assert.equal(KINDS.desk.height, DESK_AREA.top);
  assert.equal(validInterior(I), true);
  assert.deepEqual(I.furniture.filter(e => e.on === 'desk').map(e => e.id), ['desk-lamp'], 'only the lamp is left on it');
  const desk = required(footprint(required(I.furniture.find(e => e.id === 'desk'), 'furniture entry')), 'desk'), [[a, d], [w, h]] = [DESK_AREA.centre, DESK_AREA.size];
  assert.ok(desk.a[0] <= a - w / 2 && desk.a[1] >= a + w / 2 && desk.d[0] <= d - h / 2 && desk.d[1] >= d + h / 2, 'the working area lies on the desk');
});

test('from the chair the visitor sees the desk below the window', () => {
  const pose = seatPose(), screen = {width: 1440, height: 900}, win = required(I.windows.find(w => w.id === 'study'), 'win'), [a, d] = DESK_AREA.centre;
  assert.ok('sill' in win && 'height' in win);
  const far = seen(pose, [a, d - .33, DESK_AREA.top], screen), pane = seen(pose, [win.a, 0, win.sill + win.height / 2], screen);
  assert.ok(pane[1] > 0 && pane[1] < far[1] && far[1] < screen.height * .7, `window at ${pane[1]}, desk from ${far[1]}`);
});

test('leaning over, the desk lies exactly where the flat table will be drawn, at every shape of screen', () => {
  for (const aspect of ASPECTS) {
    const pose = leanPose(aspect), screen = {width: 900 * aspect, height: 900}, view = wholeTable(screen);
    assert.ok(pose.eye[2] < 2.7, 'under the ceiling'); near(pose.eye[2], DESK_AREA.top + 1.5, 'always the same height');
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      // The table's x runs toward smaller a, and its y toward larger d.
      const corner = [DESK_AREA.centre[0] + (.5 - x) * DESK_AREA.size[0], DESK_AREA.centre[1] + (y - .5) * DESK_AREA.size[1], DESK_AREA.top];
      const at = seen(pose, corner, screen), flat = toScreen(view, screen, [x * TABLE[0], y * TABLE[1]]);
      assert.ok(at[0] >= -1e-6 && at[0] <= screen.width + 1e-6 && at[1] >= -1e-6 && at[1] <= screen.height + 1e-6, `${corner} is in view at ${aspect}`);
      near(at[0], flat[0], `x of ${x},${y} at ${aspect}`, 1e-6); near(at[1], flat[1], `y of ${x},${y} at ${aspect}`, 1e-6);
    }
  }
});

test('sitting down goes from standing to the chair, a rest, the lean and the blend, without a jump', () => {
  const seat = new Seat({}), seen: string[] = []; seat.start(from(), 1000);
  let last = seat.frame(1000, WIDE);
  samePose(last.pose, from(), 'begins where they stood');
  for (let t = 1000; t <= 1000 + END; t += 10) {
    const now = seat.frame(t, WIDE);
    if (seen.at(-1) !== now.phase) seen.push(now.phase);
    assert.ok(Math.hypot(...now.pose.eye.map((v, i) => v - last.pose.eye[i])) < .05 && Math.abs(now.pose.yaw - last.pose.yaw) < .1, `no jump at ${t}`);
    assert.ok(now.blend >= last.blend); if (now.phase !== 'blending' && now.phase !== 'table') assert.equal(now.blend, 0);
    if (now.phase === 'resting') samePose(now.pose, {...seatPose(), yaw: now.pose.yaw}, 'still, in the chair');
    last = now;
  }
  assert.deepEqual(seen, ['sitting', 'resting', 'leaning', 'blending', 'table']);
  assert.equal(last.blend, 1); samePose(last.pose, {...leanPose(WIDE), yaw: last.pose.yaw}, 'over the table');
  near(Math.cos(last.pose.yaw), -1, 'facing the window'); assert.ok(Math.abs(last.pose.yaw - from().yaw) <= Math.PI, 'turned the shorter way');
});

test('a skip lands on the table at once, from any phase', () => {
  for (const after of [0, 400, 1500, 2300, 2900]) {
    const seat = new Seat({}); seat.start(from(), 0); seat.frame(after, WIDE); seat.skip(after);
    const {phase, blend} = seat.frame(after, WIDE);
    assert.equal(phase, 'table', String(after)); assert.equal(blend, 1);
  }
});

test('until the table is ready the visitor waits in the chair, and time lost to that is not made up', () => {
  const seat = new Seat({ready: false}); seat.start(from(), 0);
  assert.equal(seat.frame(9000, WIDE).phase, 'resting'); samePose(seat.frame(9500, WIDE).pose, {...seatPose(), yaw: seat.frame(9500, WIDE).pose.yaw}, 'waiting');
  seat.open(12000);
  assert.equal(seat.frame(12010, WIDE).phase, 'leaning'); assert.equal(seat.frame(12010 + PHASES.leaning, WIDE).phase, 'blending');
  const hurried = new Seat({ready: false}); hurried.start(from(), 0); hurried.skip(100);
  assert.equal(hurried.frame(110, WIDE).phase, 'resting', 'as far as they can go'); hurried.open(500);
  assert.equal(hurried.frame(500, WIDE).phase, 'table');
});

test('with reduced motion there is one short cross-fade and the camera never moves', () => {
  const seat = new Seat({reducedMotion: true}); seat.start(from(), 0);
  let reached = null;
  for (let t = 0; t <= 1000 && reached === null; t += 10) { const now = seat.frame(t, WIDE); samePose(now.pose, from(), 'still'); assert.ok(['blending', 'table'].includes(now.phase)); if (now.phase === 'table') reached = t; }
  assert.ok(required(reached, 'reached') > 0 && required(reached, 'reached') <= 350, `took ${reached} ms`);
  seat.leave(2000); let gone = null;
  for (let t = 2000; gone === null; t += 10) { const now = seat.frame(t, WIDE); samePose(now.pose, from(), 'still'); if (now.phase === 'standing') gone = t; }
  assert.ok(gone - 2000 <= 350);
  const waiting = new Seat({reducedMotion: true, ready: false}); waiting.start(from(), 0);
  assert.equal(waiting.frame(5000, WIDE).blend, 0); waiting.open(5000); assert.equal(waiting.frame(5400, WIDE).phase, 'table');
});

test('leaving goes back the same way, from wherever they had got to, to the very pose they stood in', () => {
  for (const after of [0, 300, 1400, 2200, 2900, END]) {
    const seat = new Seat({}); seat.start(from(), 0);
    let last = seat.frame(after, WIDE), t = after; const passed: string[] = [];
    seat.leave(t); assert.equal(seat.leaving, true);
    for (; last.phase !== 'standing'; t += 10) {
      assert.ok(t <= after + END, 'they do get up');
      const now = seat.frame(t, WIDE);
      assert.ok(Math.hypot(...now.pose.eye.map((v, i) => v - last.pose.eye[i])) < .05, `no jump ${t - after} ms after leaving at ${after}`); assert.ok(now.blend <= last.blend + 1e-9);
      if (passed.at(-1) !== now.phase) passed.push(now.phase);
      last = now;
    }
    assert.deepEqual(last, {phase: 'standing', pose: from(), blend: 0}, 'exactly');
    if (after === END) assert.deepEqual(passed, ['table', 'blending', 'leaning', 'sitting', 'standing'], 'without resting again');
  }
  const seat = new Seat({}); seat.start(from(), 0); seat.frame(END, WIDE); seat.leave(END, 300);
  assert.equal(seat.frame(END + 290, WIDE).phase, 'table', 'the flat table can draw back first'); assert.equal(seat.frame(END + 350, WIDE).phase, 'blending');
  seat.skip(END + 360); assert.equal(seat.frame(END + 360, WIDE).phase, 'standing', 'and this can be skipped too');
});

test('getting up with a finished picture goes to the chair, turns to its frame, stays, and only then stands', () => {
  assert.equal(LOOKING.staying, 1600);
  for (const {id, wall} of PUZZLES) {
    const seat = new Seat({}), phases: string[] = []; seat.start(from(), 0); seat.frame(END, WIDE); seat.leave(END, 320, wall);
    let last = seat.frame(END, WIDE), still = 0, chair = false;
    for (let t = END; ; t += 10) {
      const now = seat.frame(t, WIDE); if (phases.at(-1) !== now.phase) phases.push(now.phase);
      assert.ok(Math.hypot(...now.pose.eye.map((v, i) => v - last.pose.eye[i])) < .05 && Math.abs(Math.sin((now.pose.yaw - last.pose.yaw) / 2)) < .05, `no jump at ${t}`);
      if (now.phase === 'looking' && Math.abs(Math.sin(now.pose.yaw - framePose(wall, WIDE).yaw)) < 1e-9) still += 10;
      if (now.phase === 'looking' && now.pose.eye.every((v, i) => Math.abs(v - seatPose().eye[i]) < .01)) chair = true;
      last = now; if (now.phase === 'standing') break;
    }
    assert.deepEqual(phases, ['table', 'blending', 'leaning', 'looking', 'sitting', 'standing'], id); assert.ok(chair, 'by way of the chair'); near(still, 1600, 'how long it stays', 20);
    samePose(last.pose, from(), 'where they stood');
  }
});
test('the whole frame is in view while it is looked at, at every shape of screen', () => {
  for (const {wall} of PUZZLES) for (const aspect of [WIDE, 4 / 3, 390 / 844, 844 / 390]) for (const a of wall) for (const z of [-.275, .275]) {
    const screen = {width: 900 * aspect, height: 900}, [x, y] = seen(framePose(wall, aspect), [a, I.wall / 2, FRAME_CENTRE + z], screen);
    assert.ok(x > 0 && x < screen.width && y > 0 && y < screen.height, `${wall} at ${aspect}: ${x},${y}`);
  }
});
test('with reduced motion two short fades lead to the frame and back, and nothing moves', () => {
  for (const {wall} of PUZZLES) {
    const seat = new Seat({reducedMotion: true}), views: string[] = []; seat.start(from(), 0); seat.frame(400, WIDE); seat.leave(400, 0, wall);
    const times: Record<string, number> = {}; let last = null;
    for (let t = 400; last?.phase !== 'standing' && t < 9000; t += 10) {
      const now = last = seat.frame(t, WIDE); times[now.phase] = (times[now.phase] ?? 0) + 10;
      const pose = JSON.stringify(now.pose); if (views.at(-1) !== pose) views.push(pose);
      if (now.phase === 'returning') { samePose(required(now.left, 'now.left'), framePose(wall, WIDE), 'what fades away'); assert.ok(required(now.ghost, 'now.ghost') > 0 && required(now.ghost, 'now.ghost') <= 1); assert.equal(now.blend, 0); } else assert.equal(now.ghost, undefined);
    }
    assert.deepEqual(views, [framePose(wall, WIDE), from()].map(p => JSON.stringify(p)), 'two still views and nothing between');
    assert.ok(times.blending <= 360 && times.returning <= 360 && times.returning > 200, 'short fades'); near(times.looking, 1600, 'how long it stays', 20); samePose(required(last, 'last').pose, from(), 'where they stood');
  }
});
test('with reduced motion and nothing to hang there is only the fade back', () => {
  const seat = new Seat({reducedMotion: true}); seat.start(from(), 0); seat.frame(400, WIDE); seat.leave(400);
  for (let t = 400; t <= 750; t += 10) samePose(seat.frame(t, WIDE).pose, from(), 'still'); assert.equal(seat.frame(751, WIDE).phase, 'standing');
});

// ——— Reduced motion switched while they are on the way ———

// Goes on a frame at a time, noting every place the eye is in.
function watch(seat: Seat, t: number, until: string) {
  const poses: string[] = [];
  for (const end = t + 9000; ; t += 10) {
    assert.ok(t < end, `never ${until}`); const last = seat.frame(t, WIDE);
    const pose = JSON.stringify(last.pose); if (poses.at(-1) !== pose) poses.push(pose);
    if (last.phase === until) return {t, poses, last};
  }
}
const MOMENTS = Array.from({length: Math.ceil(END / 50) + 3}, (_, i) => i * 50);
test('switched on while sitting down, the camera is put back where they stood and only the table fades in', () => {
  for (const ready of [true, false]) for (const after of MOMENTS) {
    const seat = new Seat({ready}); seat.start(from(), 0); const {blend} = seat.frame(after, WIDE); seat.settle(true, after);
    const next = seat.frame(after, WIDE); samePose(next.pose, from(), `${after}`); near(next.blend, ready || after < END ? blend : 0, `the table no more nor less there at ${after}`);
    if (!ready) { assert.equal(seat.frame(after + 2000, WIDE).blend, 0); seat.open(after + 2000); }
    const start = ready ? after : after + 2000, {t, poses} = watch(seat, start, 'table'); assert.deepEqual(poses, [JSON.stringify(from())]); assert.ok(t - start <= 360, `${t - start} ms`);
    seat.leave(t); const back = watch(seat, t, 'standing'); assert.deepEqual(back.poses, [JSON.stringify(from())]);
  }
});
test('switched on while getting up, a visitor out of the table\'s sight is on their feet, and otherwise once it has faded', () => {
  for (const after of MOMENTS) {
    const seat = new Seat({}); seat.start(from(), 0); seat.frame(END, WIDE); seat.leave(END); const {blend, phase} = seat.frame(END + after, WIDE); seat.settle(true, END + after);
    const {t, poses} = watch(seat, END + after, 'standing'); assert.deepEqual(poses, [JSON.stringify(from())]); assert.ok(t - END - after <= (blend ? 360 : 10), `${phase}, ${t - END - after} ms`);
  }
});
test('switched on while going to hang a picture, what is left of the look at it is still', () => {
  const {wall} = PUZZLES[0], view = JSON.stringify(framePose(wall, WIDE)), stood = JSON.stringify(from());
  for (let after = 0; ; after += 50) {
    const seat = new Seat({}); seat.start(from(), 0); seat.frame(END, WIDE); seat.leave(END, 0, wall); const {phase} = seat.frame(END + after, WIDE); if (phase === 'standing') { assert.ok(after > 4000); break; }
    seat.settle(true, END + after); const {t, poses} = watch(seat, END + after, 'standing'); assert.ok(poses.every(p => p === view || p === stood) && poses.length <= 2 && poses.at(-1) === stood, `${phase} at ${after}`);
    if (phase === 'sitting') assert.equal(poses.length, 1); else if (after < 3700) assert.equal(poses[0], view, `${phase} at ${after}`);   // by then they have seen it
    assert.ok(t - END - after <= 350 + LOOKING.staying + LOOKING.fading + 30, `${phase} at ${after}: ${t - END - after} ms`);
  }
});
test('switched off, a move not yet begun is made as usual, and a fade under way is let finish', () => {
  const early = new Seat({reducedMotion: true, ready: false}); early.start(from(), 0); early.frame(500, WIDE); early.settle(false, 500); samePose(early.frame(500, WIDE).pose, from(), 'they set out from there');
  assert.ok(watch(early, 500, 'resting').poses.length > 50); early.open(2000); assert.ok(watch(early, 2000, 'table').poses.length > 50);
  const fading = new Seat({reducedMotion: true}); fading.start(from(), 0); fading.frame(200, WIDE); fading.settle(false, 200); assert.deepEqual(watch(fading, 200, 'table').poses, [JSON.stringify(from())]);
  fading.leave(1000); assert.ok(watch(fading, 1000, 'standing').poses.length > 50, 'and getting up is as usual');
  const there = new Seat({reducedMotion: true}); there.start(from(), 0); there.frame(900, WIDE); there.settle(false, 900); assert.equal(there.frame(900, WIDE).blend, 1); there.leave(1000); assert.ok(watch(there, 1000, 'standing').poses.length > 50);
  const going = new Seat({reducedMotion: true}); going.start(from(), 0); going.frame(900, WIDE); going.leave(900); going.frame(1000, WIDE); going.settle(false, 1000); assert.deepEqual(watch(going, 1000, 'standing').poses, [JSON.stringify(from())]);
  // And so is the look at a frame: they are not put back in the chair, or on their feet before they have seen it.
  const {wall} = PUZZLES[0], looking = new Seat({reducedMotion: true}); looking.start(from(), 0); looking.frame(900, WIDE); looking.leave(900, 0, wall); assert.equal(looking.frame(1600, WIDE).phase, 'looking'); looking.settle(false, 1600);
  const rest = watch(looking, 1600, 'standing'); assert.deepEqual(rest.poses, [framePose(wall, WIDE), from()].map(p => JSON.stringify(p))); near(rest.t, 900 + 350 + LOOKING.staying + LOOKING.fading, 'when they stand', 30);
  // Back and forth, however often, it still ends.
  for (const gap of [70, 130, 410]) { const seat = new Seat({ready: false}); seat.start(from(), 0); let t = 0; for (let on = true; t < 6000; t += gap, on = !on) { if (t > 1500) seat.open(t); seat.settle(on, t); seat.frame(t, WIDE); } const {t: at} = watch(seat, t, 'table'); seat.leave(at); for (let on = true, end = at + 6000; seat.frame(t = Math.max(t, at) + gap, WIDE).phase !== 'standing'; on = !on) { assert.ok(t < end); seat.settle(on, t); } }
});
