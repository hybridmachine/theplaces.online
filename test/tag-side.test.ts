// Which side of a thing set down its paper tag lies on, and what in the yard would hide the thing itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {LAKESIDE_DRESSING, shrubPlan} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import type {Spot} from '../shared/mementos.ts';
import {canRest, inReach, tagSide} from '../shared/resting.ts';

const EAST = Math.PI / 2, WEST = -EAST, NORTH = 0;
// As far as the lake stone's tag goes, the same on either side.
const REACH = {left: {aside: .18, near: .16}, right: {aside: .18, near: .16}};
const yard = (x: number, y: number, yaw = NORTH): Spot => ({place: 'yard', position: [x, y], yaw});
const side = (spot: Spot, usual: 'left' | 'right' = 'right') => { assert.ok(canRest(spot), JSON.stringify(spot)); return tagSide(spot, usual, REACH); };

test('in the open a tag lies on its usual side', () => {
  for (const usual of ['left', 'right'] as const) for (const yaw of [0, 1, 2, 3, 4, 5]) {
    assert.equal(side(yard(20, 15, yaw), usual), usual);
    assert.equal(side({place: 'cabin', floor: 0, position: [8.7, 3], yaw}, usual), usual);
  }
});

test('beside a wall it goes to the other side, whichever way that is', () => {
  // The yard's stone wall, drawn .25 m either side of its line at x = 40.
  assert.equal(side(yard(39.6, 10, NORTH)), 'left');
  assert.equal(side(yard(39.6, 10, Math.PI)), 'right', 'the wall is on the left now');
  assert.equal(side(yard(39.6, 10, Math.PI), 'left'), 'right');
  assert.equal(side(yard(39.2, 10, NORTH)), 'right', 'far enough from it');
  // The living room's back wall is at d = 7.
  const back = I.rooms.find(r => r.id === 'living')?.d[1] ?? NaN;
  const spot: Spot = {place: 'cabin', floor: 0, position: [6.4, back - .2], yaw: WEST};
  assert.equal(side(spot), 'left');
  assert.equal(side({...spot, yaw: EAST}), 'right');
});

test('it is not left hanging over an edge or a stair', () => {
  // The Crown's rail is at the west end of its deck, and the ship's lookout is hardly wider than what lies on it.
  assert.equal(side({place: 'treehouse', surface: '28', position: [-13.4, -.6], yaw: NORTH}), 'right');
  for (const spot of [{place: 'treehouse', surface: '28', yaw: 0}, {place: 'ship', surface: 'weather', yaw: 0}] as const) {
    let switched = 0;
    for (let x = -16; x < 20; x += .05) for (const y of [-2.6, -2, -1, 0, 1, 2]) {
      const at: Spot = {...spot, position: [x, y]};
      if (canRest(at) && tagSide(at, 'right', REACH) === 'left') switched++;
    }
    assert.ok(switched > 0, `${spot.place}: somewhere the right is blocked`);
  }
});

test('with neither side clear it stays on its usual one', () => {
  const long = {left: {aside: 9, near: .1}, right: {aside: 9, near: .1}};
  for (const usual of ['left', 'right'] as const) assert.equal(tagSide({place: 'cabin', floor: 0, position: [3, 4], yaw: 0}, usual, long), usual);
});

test('only how far that tag reaches counts', () => {
  const spot = yard(39.6, 10), short = {...REACH, right: {aside: .1, near: .1}};
  assert.equal(tagSide(spot, 'right', REACH), 'left');
  assert.equal(tagSide(spot, 'right', short), 'right');
});

test('nothing is set down where a shrub would hide it', () => {
  const [first] = shrubPlan(S, LAKESIDE_DRESSING), [x, y] = first.foot;
  assert.equal(shrubPlan(S, LAKESIDE_DRESSING).length, 5);
  // North of the shrub at the cottage's north-west corner: set down by someone standing in the leaves, or in the open.
  const far = first.size + .45;
  assert.equal(canRest(yard(x, y + far, NORTH)), false, 'seen through it');
  assert.equal(canRest(yard(x, y + far, Math.PI)), true, 'seen from the open side');
  for (const {foot, size} of shrubPlan(S, LAKESIDE_DRESSING)) for (let turn = 0; turn < 6; turn++) {
    assert.equal(canRest(yard(foot[0] + size * .8 * Math.sin(turn), foot[1] + size * .8 * Math.cos(turn), turn)), false, 'under it');
  }
});

test('the oak’s trunk hides what is behind it', () => {
  const [x, y] = S.oak.position, bell = (dx: number, dy: number) => [{id: 'bell' as const, spot: yard(x + dx, y + dy)}];
  const from = (dx: number, dy: number, tx: number, ty: number) => ({place: 'yard' as const, position: [x + dx, y + dy], yaw: Math.atan2(tx - dx, ty - dy), pitch: 0});
  // Both just clear of the bark, 1.55 m apart: the straight way between them goes through the foot of the trunk.
  assert.equal(inReach(from(-.78, 0.84, .77, 0.94), bell(.77, .94)), null);
  assert.equal(inReach(from(-.78, 1.3, .77, 1.3), bell(.77, 1.3)), 'bell', 'past it, there is nothing in the way');
});
