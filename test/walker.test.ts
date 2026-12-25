import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {terrainHeight, walkable} from '../shared/space.ts';
import {eyePosition, glide, glideClear, stepWalker, WALK} from '../shared/walker.ts';

const still = {forward: 0, strafe: 0, turn: 0, fast: false, look: [0, 0]};
const walk = (state: import('../shared/walker.ts').Pose, input: import('../shared/walker.ts').WalkInput, seconds: number, dt = 1 / 30) => {
  for (let i = 0, frames = Math.round(seconds / dt); i < frames; i++) state = stepWalker(S, state, {...still, ...input}, dt);
  return state;
};
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('W walks forward along the heading at 1.4 m/s; Shift at 2.4', () => {
  const a = walk(S.arrival, {forward: 1}, 1);
  assert.ok(Math.abs(a.position[0] - 1.4) < 1e-6 && Math.abs(a.position[1]) < 1e-6, `${a.position}`);
  assert.ok(Math.abs(dist(walk(S.arrival, {forward: 1, fast: true}, 1).position, [0, 0]) - 2.4) < 1e-6);
});
test('diagonal walking is no faster than straight', () => {
  assert.ok(dist(walk(S.arrival, {forward: 1, strafe: 1}, 1).position, [0, 0]) <= 1.4 + 1e-6);
});
test('D strafes to the right of the heading', () => {
  assert.ok(walk(S.arrival, {strafe: 1}, 1).position[1] < -1);   // facing east, right is south
});
test('the visitor never ends up anywhere unwalkable, whatever they hold down', () => {
  for (const yaw of [0, .7, 1.57, 2.4, 3.14, 4.0, 4.71, 5.6]) {
    let state = {...S.arrival, yaw};
    for (let i = 0; i < 3000; i++) {
      state = stepWalker(S, state, {...still, forward: 1, fast: true}, 1 / 30);
      assert.ok(walkable(S, state.position), `yaw ${yaw} step ${i} at ${state.position}`);
      assert.ok(state.position.every(Number.isFinite));
    }
  }
});
test('walking into the cabin slides along it rather than stopping dead', () => {
  const start = {position: [10, 4], yaw: Math.PI / 2, pitch: 0};   // due east, meeting the long wall at an angle
  const touching = walk(start, {forward: 1}, 8), later = walk(touching, {forward: 1}, 8);
  assert.ok(dist(touching.position, later.position) > 2, `${touching.position} -> ${later.position}`);
});
test('a long frame gap moves no further than one clamped step', () => {
  const end = stepWalker(S, S.arrival, {...still, forward: 1, fast: true}, 600);
  assert.ok(dist(end.position, [0, 0]) <= WALK.fast * WALK.maxStep + 1e-9);
});
test('looking is clamped in pitch and wrapped in yaw', () => {
  const s = stepWalker(S, S.arrival, {...still, look: [-10, 9]}, 1 / 30);
  assert.equal(s.pitch, WALK.pitchLimit);
  assert.ok(s.yaw >= 0 && s.yaw < Math.PI * 2);
});
test('arrow-key tilt looks up and down at a steady rate and stops at the limit', () => {
  const up = walk(S.arrival, {tilt: 1}, .5), down = walk(S.arrival, {tilt: -1}, .5);
  assert.ok(Math.abs(up.pitch - WALK.tilt * .5) < 1e-6, `${up.pitch}`);
  assert.ok(Math.abs(down.pitch + WALK.tilt * .5) < 1e-6, `${down.pitch}`);
  assert.deepEqual(up.position, S.arrival.position); assert.equal(up.yaw, S.arrival.yaw);
  assert.equal(walk(S.arrival, {tilt: 1}, 10).pitch, WALK.pitchLimit);
  assert.equal(walk(S.arrival, {tilt: -1}, 10).pitch, -WALK.pitchLimit);
});
test('turning and walking combine: the walk follows the new heading', () => {
  const s = walk(S.arrival, {forward: 1, turn: 1}, 1);
  assert.ok(Math.abs(s.yaw - (S.arrival.yaw + WALK.turn)) < 1e-6);
  assert.ok(s.position[1] < -.3, `${s.position}`);   // curving right of east is south
});
test('the eye rides 1.6 m above the ground', () => {
  assert.equal(eyePosition(S, S.arrival)[2], terrainHeight(S, 0, 0) + 1.6);
});
test('glide starts and ends exactly and turns the short way', () => {
  const from = {position: [5, 5], yaw: .1, pitch: .3}, to = {position: [0, 0], yaw: 6.2, pitch: 0};
  assert.deepEqual(glide(from, to, 0), from); assert.deepEqual(glide(from, to, 1), to);
  const mid = glide(from, to, .5).yaw; assert.ok(mid < .1 || mid > 6.2, `${mid}`);
});

test('a glide home is clear only where the straight way keeps to walkable ground', () => {
  const home = S.arrival.position;
  assert.equal(glideClear(S, [10, 2], home), true); assert.equal(glideClear(S, home, home), true);
  assert.equal(glideClear(S, [16, 10], home), false, 'through the tomato bed');
  assert.equal(glideClear(S, [9, 9], home), false, 'through the oak');
  assert.equal(glideClear(S, [30, 12], home), false, 'through the cabin');
});

import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {floorArea, onStair} from '../shared/interior.ts';
import {indoorEye, stepIndoors} from '../shared/walker.ts';

const indoors = (state: import('../shared/walker.ts').Pose, input: Partial<typeof still>, seconds: number, dt = 1 / 30) => {
  for (let i = 0, n = Math.round(seconds / dt); i < n; i++) state = stepIndoors(I, state, {...still, ...input}, dt);
  return state;
};
const entry = {place: 'cabin', floor: 0, ...I.entry};
const standable = (s: import('../shared/walker.ts').Pose) => onStair(I, s.position) || floorArea(I, required(s.floor, 's.floor'), s.position);

test('indoors W walks along +d from the entry at 1.4 m/s', () => {
  const s = indoors(entry, {forward: 1}, 1);
  assert.ok(Math.abs(s.position[1] - (I.entry.position[1] + 1.4)) < 1e-6 && s.position[0] === 9 && s.floor === 0 && s.place === 'cabin');
});
test('held into any wall from any heading, the visitor stays standable and on their floor', () => {
  for (const start of [entry, {...entry, floor: 1, position: [9, 6.3]}, {...entry, position: [3.5, 3.5]}, {...entry, floor: 1, position: [3, 9]}])
    for (let k = 0; k < 16; k++) {
      let s = {...start, yaw: k * Math.PI / 8};
      for (let i = 0; i < 1500; i++) { s = stepIndoors(I, s, {...still, forward: 1, fast: true}, 1 / 30); assert.ok(standable(s), `${start.position} yaw ${k} step ${i} at ${s.position} floor ${s.floor}`); }
    }
});
test('up the stair to the landing, and down again', () => {
  let s = indoors({...entry, position: [10.3, 1.2]}, {forward: 1}, 4);
  assert.equal(s.floor, 1); assert.ok(s.position[1] > 5.4);
  assert.ok(Math.abs(indoorEye(I, s, 1.6)[2] - 4.6) < 1e-9);
  s = indoors({...s, yaw: Math.PI}, {forward: 1}, 4);
  assert.equal(s.floor, 0); assert.ok(s.position[1] < 1.5);
});
test('turning back halfway up returns to the floor one came from', () => {
  let s = indoors({...entry, position: [10.3, 1.2]}, {forward: 1}, 1.5);
  assert.ok(onStair(I, s.position)); assert.ok(indoorEye(I, s, 1.6)[2] > 1.7);
  s = indoors({...s, yaw: Math.PI}, {forward: 1}, 3);
  assert.equal(s.floor, 0);
});
test('from the landing one cannot walk into the stairwell', () => {
  const s = indoors({...entry, floor: 1, position: [9.3, 3], yaw: Math.PI / 2}, {forward: 1}, 1 / 3);
  assert.ok(s.position[0] <= 9.6 - I.eyeClear + 1e-9 && s.floor === 1 && !onStair(I, s.position));
});

test('holding W into the open door leaf from either side never crosses it', () => {
  for (const [start, yaw, side] of [[[9, .8], -Math.PI / 2, 1], [[8, .8], Math.PI / 2, -1]] as const) {   // (the second clear of the umbrella stand)
    let s: import('../shared/walker.ts').Pose = {...entry, position: [...start], yaw};
    for (let i = 0; i < 150; i++) {
      s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
      assert.ok(Math.sign(s.position[0] - 8.5) === side || s.position[1] >= 1, `crossed at ${s.position}`);
      assert.ok(standable(s));
    }
    assert.ok(Math.abs(s.position[0] - 8.5) >= .27, `stopped at the leaf: ${s.position}`);
  }
});
test('the living room, the study and the stair are all still reached from the entry spot', () => {
  const study = indoors({...entry, yaw: Math.PI / 2}, {forward: 1}, 2);   // east from the entry spot, through the study door
  assert.ok(study.position[0] > 11.5 && study.floor === 0 && standable(study));
  const toLiving = indoors({...entry, position: [8, 3.5], yaw: -Math.PI / 2}, {forward: 1}, 2);
  assert.ok(toLiving.position[0] < 6.5 && toLiving.floor === 0);
  const up = indoors({...entry, position: [10.3, 1.0], yaw: 0}, {forward: 1}, 4);
  assert.equal(up.floor, 1);
});

test('holding W into the chimney breast from any side never enters it', () => {
  for (const [floor, start, yaw] of [[0, [2, 3.5], -Math.PI / 2], [0, [.4, 1.5], 0], [0, [.4, 5.5], Math.PI], [1, [2, 3.5], -Math.PI / 2], [1, [.4, 1.5], 0], [1, [.4, 5.5], Math.PI]] as const) {
    let s: import('../shared/walker.ts').Pose = {...entry, floor, position: [...start], yaw};
    assert.ok(standable(s), `${floor} ${start}`);
    for (let i = 0; i < 240; i++) {
      s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
      assert.ok(standable(s) && s.floor === floor, `${floor} ${start} entered at ${s.position}`);
      for (const o of I.breasts) if (o.floor === floor) assert.ok(!(s.position[0] < o.a[1] && s.position[1] > o.d[0] && s.position[1] < o.d[1]), `inside the breast at ${s.position}`);
    }
  }
});

test('held into the sofa\'s front the walker stops 0.25 m short, and slides along it on a diagonal', () => {
  const sofa = required(I.obstacles.find(o => o.id === 'sofa'), 'sofa'), inside = (p: readonly number[]) => p[0] > sofa.a[0] && p[0] < sofa.a[1] && p[1] > sofa.d[0] && p[1] < sofa.d[1];
  const start = {...entry, position: [4.2, 3.5]};
  assert.ok(standable(start));
  let s = {...start, yaw: Math.PI / 2};
  for (let i = 0; i < 120; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && s.floor === 0 && !inside(s.position), `entered at ${s.position}`);
  }
  assert.ok(s.position[0] <= sofa.a[0] - .25 + 1e-9, `stopped at ${s.position}`);
  assert.ok(s.position[0] > sofa.a[0] - .35, `pressed close: ${s.position}`);
  let g = {...start, yaw: Math.PI / 4};
  for (let i = 0; i < 30; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inside(g.position), `entered at ${g.position}`);
  }
  assert.ok(g.position[0] <= sofa.a[0] - .25 + 1e-9 && g.position[1] > start.position[1] + .5, `slid along it to ${g.position}`);
});

test('walking at a dining chair stops the eye\'s clearance short of it and slides along it', () => {
  const ch = I.obstacles.find(o => o.id === 'chair-dining-5');
  assert.ok(ch, 'chair-dining-5 obstacle exists');
  const inside = (p: readonly number[]) => p[0] > ch.a[0] && p[0] < ch.a[1] && p[1] > ch.d[0] && p[1] < ch.d[1];
  const start = {...entry, position: [9, 7.5]};
  assert.ok(standable(start));
  let s = {...start, yaw: 0};   // straight +d toward chair-dining-5
  for (let i = 0; i < 90; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inside(s.position), `entered at ${s.position}`);
  }
  assert.ok(s.position[1] <= ch.d[0] - I.eyeClear + 1e-9, `stopped at ${s.position}`);
  assert.ok(s.position[1] > ch.d[0] - I.eyeClear - .1, `pressed close: ${s.position}`);
  let g = {...start, yaw: Math.PI / 4};   // diagonal +a/+d, sliding east along the chair
  for (let i = 0; i < 45; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inside(g.position), `entered at ${g.position}`);
  }
  assert.ok(g.position[0] > start.position[0] + .5, `slid along chair to ${g.position}`);
});

test('walking from the hall opening round the table to the dining window arrives', () => {
  // From the hall-dining opening, east toward the side wall, north past the chairs, then west to the dining window spot.
  let s = {...entry, position: [9, 7.4], yaw: Math.PI / 2};
  assert.ok(standable(s));
  for (let i = 0; i < 40 && s.position[0] < 10.42; i++) s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
  assert.ok(s.position[0] >= 10.35, `reached side wall: ${s.position}`);
  s = {...s, yaw: 0};   // north (+d) past chairs 3 & 4 toward the back wall
  for (let i = 0; i < 120 && s.position[1] < I.spots.diningWindow[1]; i++) s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
  assert.ok(s.position[1] >= I.spots.diningWindow[1] - .05, `reached back wall: ${s.position}`);
  s = {...s, yaw: -Math.PI / 2};   // west (-a) to the dining window spot
  for (let i = 0; i < 40 && s.position[0] > I.spots.diningWindow[0]; i++) s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
  assert.ok(Math.hypot(s.position[0] - I.spots.diningWindow[0], s.position[1] - I.spots.diningWindow[1]) < .15, `arrived at ${s.position}`);
  assert.ok(standable(s));
});

test('walking from the study shelves toward the desk stops at its footprint and slides along it', () => {
  const desk = I.obstacles.find(o => o.id === 'desk');
  assert.ok(desk, 'desk obstacle exists');
  const inside = (p: readonly number[]) => p[0] > desk.a[0] && p[0] < desk.a[1] && p[1] > desk.d[0] && p[1] < desk.d[1];
  // Start in front of the east side of the desk (clear of chair-desk at a = 13.8), heading straight -d toward the desk.
  const start = {...entry, position: [14.35, I.spots.shelves[1]]};
  assert.ok(standable(start));
  let s = {...start, yaw: Math.PI};   // straight -d
  for (let i = 0; i < 150; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inside(s.position), `entered desk at ${s.position}`);
  }
  assert.ok(s.position[1] >= desk.d[1] + I.eyeClear - 1e-9, `stopped short of desk: ${s.position}`);
  assert.ok(s.position[1] < desk.d[1] + I.eyeClear + .1, `pressed close to desk: ${s.position}`);
  let g = {...start, yaw: Math.PI - Math.PI / 4};   // diagonal +a / -d, sliding east along the desk
  for (let i = 0; i < 150; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inside(g.position), `entered desk while sliding at ${g.position}`);
  }
  assert.ok(g.position[0] > desk.a[1] + .1, `slid east past desk to ${g.position}`);
});

test('walking into the bed\'s side and into a passage wardrobe stops and slides', () => {
  const bed = I.obstacles.find(o => o.id === 'bed');
  assert.ok(bed, 'bed obstacle exists');
  const inBed = (p: readonly number[]) => p[0] > bed.a[0] && p[0] < bed.a[1] && p[1] > bed.d[0] && p[1] < bed.d[1];
  const bedStart = {...entry, position: [12.7, 10.6]};
  assert.ok(standable(bedStart));
  let s = {...bedStart, yaw: Math.PI / 2};   // straight +a into bed's west side
  for (let i = 0; i < 120; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inBed(s.position), `entered bed at ${s.position}`);
  }
  assert.ok(s.position[0] <= bed.a[0] - I.eyeClear + 1e-9, `stopped at bed: ${s.position}`);
  assert.ok(s.position[0] > bed.a[0] - I.eyeClear - .1, `pressed close to bed: ${s.position}`);
  let g = {...bedStart, yaw: Math.PI * 3 / 4};   // diagonal +a / -d, sliding north toward foot of bed
  for (let i = 0; i < 60; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inBed(g.position), `entered bed while sliding: ${g.position}`);
  }
  assert.ok(g.position[1] < bedStart.position[1] - .5, `slid along bed to ${g.position}`);

  const w = I.obstacles.find(o => o.id === 'wardrobe-passage-1');
  assert.ok(w, 'wardrobe-passage-1 obstacle exists');
  const inW = (p: readonly number[]) => p[0] > w.a[0] && p[0] < w.a[1] && p[1] > w.d[0] && p[1] < w.d[1];
  const wStart = {...entry, position: [11.7, 5.5]};
  assert.ok(standable(wStart));
  let ws = {...wStart, yaw: Math.PI};   // straight -d into wardrobe
  for (let i = 0; i < 90; i++) {
    ws = stepIndoors(I, ws, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(ws) && !inW(ws.position), `entered wardrobe at ${ws.position}`);
  }
  assert.ok(ws.position[1] >= w.d[1] + I.eyeClear - 1e-9, `stopped at wardrobe: ${ws.position}`);
  assert.ok(ws.position[1] < w.d[1] + I.eyeClear + .1, `pressed close to wardrobe: ${ws.position}`);
  let wg = {...wStart, yaw: Math.PI - Math.PI / 4};   // diagonal +a / -d, sliding east along wardrobe
  for (let i = 0; i < 45; i++) {
    wg = stepIndoors(I, wg, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(wg) && !inW(wg.position), `entered wardrobe while sliding: ${wg.position}`);
  }
  assert.ok(wg.position[0] > wStart.position[0] + .4, `slid along wardrobe to ${wg.position}`);
});

test('walking from spots.bath toward the bathtub stops at its footprint less eye clearance and slides along it', () => {
  const tub = I.obstacles.find(o => o.id === 'bathtub');
  assert.ok(tub, 'bathtub obstacle exists');
  const inTub = (p: readonly number[]) => p[0] > tub.a[0] && p[0] < tub.a[1] && p[1] > tub.d[0] && p[1] < tub.d[1];
  const start = {...entry, position: [...I.spots.bath]};
  assert.ok(standable(start));
  let s = {...start, yaw: 0};   // straight +d toward the bathtub
  for (let i = 0; i < 90; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inTub(s.position), `entered bathtub at ${s.position}`);
  }
  assert.ok(s.position[1] <= tub.d[0] - I.eyeClear + 1e-9, `stopped at bathtub: ${s.position}`);
  assert.ok(s.position[1] > tub.d[0] - I.eyeClear - .1, `pressed close to bathtub: ${s.position}`);
  let g = {...start, yaw: Math.PI / 4};   // diagonal +a / +d, sliding east along the bathtub
  for (let i = 0; i < 60; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inTub(g.position), `entered bathtub while sliding: ${g.position}`);
  }
  assert.ok(g.position[0] > start.position[0] + .5, `slid east along bathtub to ${g.position}`);
});

test('walking toward a pantry shelf stops at its footprint less eye clearance and slides along it', () => {
  const shelf = I.obstacles.find(o => o.id === 'pantry-shelf-1');
  assert.ok(shelf, 'pantry-shelf-1 obstacle exists');
  const inShelf = (p: readonly number[]) => p[0] > shelf.a[0] && p[0] < shelf.a[1] && p[1] > shelf.d[0] && p[1] < shelf.d[1];
  const start = {...entry, position: [...I.spots.pantry]};
  assert.ok(standable(start));
  let s = {...start, yaw: Math.PI};   // straight -d toward pantry-shelf-1
  for (let i = 0; i < 90; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inShelf(s.position), `entered pantry shelf at ${s.position}`);
  }
  assert.ok(s.position[1] >= shelf.d[1] + I.eyeClear - 1e-9, `stopped at shelf: ${s.position}`);
  assert.ok(s.position[1] < shelf.d[1] + I.eyeClear + .1, `pressed close to shelf: ${s.position}`);
  let g = {...start, yaw: Math.PI + Math.PI / 4};   // diagonal -a / -d, sliding west along the shelf
  for (let i = 0; i < 45; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inShelf(g.position), `entered pantry shelf while sliding: ${g.position}`);
  }
  assert.ok(g.position[0] < start.position[0] - .3, `slid west along shelf to ${g.position}`);
});

test('walking on floor 1 from upperSpots.skyWindow toward the daybed stops at its footprint less eye clearance and slides along it', () => {
  const bed = I.obstacles.find(o => o.id === 'daybed');
  assert.ok(bed, 'daybed obstacle exists');
  const inBed = (p: readonly number[]) => p[0] > bed.a[0] && p[0] < bed.a[1] && p[1] > bed.d[0] && p[1] < bed.d[1];
  const start = {place: 'cabin', floor: 1, position: [...I.upperSpots.skyWindow], yaw: 0, pitch: 0};
  assert.ok(standable(start));
  let s = {...start, yaw: 0};   // straight +d toward the daybed
  for (let i = 0; i < 90; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inBed(s.position), `entered daybed at ${s.position}`);
  }
  assert.ok(s.position[1] <= bed.d[0] - I.eyeClear + 1e-9, `stopped at daybed: ${s.position}`);
  assert.ok(s.position[1] > bed.d[0] - I.eyeClear - .1, `pressed close to daybed: ${s.position}`);
  let g = {...start, yaw: Math.PI / 4};   // diagonal +a / +d sliding east
  for (let i = 0; i < 60; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inBed(g.position), `entered daybed while sliding: ${g.position}`);
  }
  assert.ok(g.position[0] > start.position[0] + .5, `slid east along daybed to ${g.position}`);
});

test('walking in bedroom-2 toward bed-2 stops at its footprint less eye clearance and slides along it', () => {
  const bed = I.obstacles.find(o => o.id === 'bed-2');
  assert.ok(bed, 'bed-2 obstacle exists');
  const inBed = (p: readonly number[]) => p[0] > bed.a[0] && p[0] < bed.a[1] && p[1] > bed.d[0] && p[1] < bed.d[1];
  const start = {place: 'cabin', floor: 1, position: [2.4, 3.2], yaw: Math.PI, pitch: 0};
  assert.ok(standable(start));
  let s = {...start};   // straight -d toward bed-2
  for (let i = 0; i < 90; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inBed(s.position), `entered bed-2 at ${s.position}`);
  }
  assert.ok(s.position[1] >= bed.d[1] + I.eyeClear - 1e-9, `stopped at bed-2: ${s.position}`);
  assert.ok(s.position[1] < bed.d[1] + I.eyeClear + .1, `pressed close to bed-2: ${s.position}`);
  let g = {...start, yaw: Math.PI - Math.PI / 4};   // diagonal +a / -d sliding east
  for (let i = 0; i < 45; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inBed(g.position), `entered bed-2 while sliding: ${g.position}`);
  }
  assert.ok(g.position[0] > start.position[0] + .4, `slid east along bed-2 to ${g.position}`);
});

test('walking in the library nook toward nook-eave-shelves stops at its footprint less eye clearance and slides along it', () => {
  const shelf = I.obstacles.find(o => o.id === 'nook-eave-shelves');
  assert.ok(shelf, 'nook-eave-shelves obstacle exists');
  const inShelf = (p: readonly number[]) => p[0] > shelf.a[0] && p[0] < shelf.a[1] && p[1] > shelf.d[0] && p[1] < shelf.d[1];
  const start = {place: 'cabin', floor: 1, position: [10.15, 9.6], yaw: 0, pitch: 0};
  assert.ok(standable(start));
  let s = {...start};   // straight +d toward the eave shelves
  for (let i = 0; i < 90; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inShelf(s.position), `entered nook-eave-shelves at ${s.position}`);
  }
  assert.ok(s.position[1] <= shelf.d[0] - I.eyeClear + 1e-9, `stopped at nook-eave-shelves: ${s.position}`);
  assert.ok(s.position[1] > shelf.d[0] - I.eyeClear - .1, `pressed close to nook-eave-shelves: ${s.position}`);
});

test('walking on floor 1 from upperSpots.bathTub toward bath-upper-tub stops at its footprint less eye clearance and slides along it', () => {
  const tub = I.obstacles.find(o => o.id === 'bath-upper-tub');
  assert.ok(tub, 'bath-upper-tub obstacle exists');
  const inTub = (p: readonly number[]) => p[0] > tub.a[0] && p[0] < tub.a[1] && p[1] > tub.d[0] && p[1] < tub.d[1];
  const start = {place: 'cabin', floor: 1, position: [...I.upperSpots.bathTub], yaw: 0, pitch: 0};
  assert.ok(standable(start));
  let s = {...start};
  for (let i = 0; i < 90; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inTub(s.position), `entered bath-upper-tub at ${s.position}`);
  }
  assert.ok(s.position[1] <= tub.d[0] - I.eyeClear + 1e-9, `stopped at tub: ${s.position}`);
  assert.ok(s.position[1] > tub.d[0] - I.eyeClear - .1, `pressed close to tub: ${s.position}`);
  let g = {...start, yaw: Math.PI / 4};
  for (let i = 0; i < 60; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inTub(g.position), `entered bath-upper-tub while sliding: ${g.position}`);
  }
  assert.ok(g.position[0] > start.position[0] + .4, `slid east along bath-upper-tub to ${g.position}`);
});

test('walking on floor 1 stops at trunk-1 in box-room and slides along linen-press in linen', () => {
  const trunk = I.obstacles.find(o => o.id === 'trunk-1');
  assert.ok(trunk, 'trunk-1 obstacle exists');
  const inTrunk = (p: readonly number[]) => p[0] > trunk.a[0] && p[0] < trunk.a[1] && p[1] > trunk.d[0] && p[1] < trunk.d[1];
  let s = {place: 'cabin', floor: 1, position: [15.85, 8.2], yaw: 0, pitch: 0};
  assert.ok(standable(s));
  for (let i = 0; i < 60; i++) {
    s = stepIndoors(I, s, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(s) && !inTrunk(s.position), `entered trunk-1 at ${s.position}`);
  }
  assert.ok(s.position[1] <= trunk.d[0] - I.eyeClear + 1e-9, `stopped at trunk-1: ${s.position}`);
  assert.ok(s.position[1] > trunk.d[0] - I.eyeClear - .1, `pressed close to trunk-1: ${s.position}`);
  let gt = {place: 'cabin', floor: 1, position: [15.85, 8.2], yaw: Math.PI / 4, pitch: 0};
  for (let i = 0; i < 60; i++) {
    gt = stepIndoors(I, gt, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(gt) && !inTrunk(gt.position), `entered trunk-1 while sliding: ${gt.position}`);
  }
  assert.ok(gt.position[0] > 15.85 + .4, `slid east along trunk-1 to ${gt.position}`);

  const press = I.obstacles.find(o => o.id === 'linen-press');
  assert.ok(press, 'linen-press obstacle exists');
  const inPress = (p: readonly number[]) => p[0] > press.a[0] && p[0] < press.a[1] && p[1] > press.d[0] && p[1] < press.d[1];
  const startL = {place: 'cabin', floor: 1, position: [...I.upperSpots.linenShelf], yaw: Math.PI, pitch: 0};
  assert.ok(standable(startL));
  let l = {...startL};
  for (let i = 0; i < 60; i++) {
    l = stepIndoors(I, l, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(l) && !inPress(l.position), `entered linen-press at ${l.position}`);
  }
  assert.ok(l.position[1] >= press.d[1] + I.eyeClear - 1e-9, `stopped at linen-press: ${l.position}`);
  assert.ok(l.position[1] < press.d[1] + I.eyeClear + .1, `pressed close to linen-press: ${l.position}`);
  let g = {...startL, yaw: Math.PI + Math.PI / 4};   // diagonal -a / -d sliding west
  for (let i = 0; i < 45; i++) {
    g = stepIndoors(I, g, {...still, forward: 1}, 1 / 30);
    assert.ok(standable(g) && !inPress(g.position), `entered linen-press while sliding: ${g.position}`);
  }
  assert.ok(g.position[0] < startL.position[0] - .4, `slid west along linen-press to ${g.position}`);
});
