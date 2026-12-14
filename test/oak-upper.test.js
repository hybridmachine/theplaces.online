import test from 'node:test';
import assert from 'node:assert/strict';
import {oakFlights, oakEye, oakNext, oakRoute, stepOak, validOakPose, oakSurface, upperRooms, oakRooms, canopyRooms, crownRooms} from '../shared/oak-rooms.js';

const pose = (surface, position, yaw = 0) => ({place: 'treehouse', surface, position, yaw, pitch: -.18});
const on = ({x,y,ns}, along, offset = 0) => [x + (ns ? offset : along), y + (ns ? along : offset)];

test('A–H have 18 even rises and 17 treads. Walking and tapping share the same landing height and side rails', () => {
  assert.deepEqual(oakFlights.map(s => s.id), [...'ABCDEFGH']);
  for (const s of oakFlights) {
    assert.equal(s.length / (s.rises - 1), .25);
    assert.ok(Math.abs(s.rises * s.rise - 3.24) < 1e-9);
    assert.equal(s.width, 1.4);
    for (const sign of [-1, 1]) for (const offset of [-.22, 0, .22]) {
      const start = on(s, -sign * 2.8, offset), end = on(s, sign * 2.8, offset);
      let p = pose(sign > 0 ? s.from : s.to, start, s.ns ? 0 : Math.PI / 2);
      const target = {point: end, height: sign > 0 ? s.base + 3.24 : s.base};
      assert.ok(validOakPose(p, [], .45));
      assert.deepEqual(oakRoute(p, target), [end]);
      assert.equal(oakRoute(p, {...target, height: target.height - sign * 3.24}), null);
      for (let i = 0; i < 56; i++) {
        const next = stepOak(p, {forward: sign}, 1 / 14);
        assert.ok(validOakPose(next, [], .45), s.id + ' ' + JSON.stringify(next));
        assert.equal(next.pitch, p.pitch);
        assert.ok(sign * (oakEye(next)[2] - oakEye(p)[2]) >= -1e-10);
        assert.ok(Math.abs(oakEye(next)[2] - oakEye(p)[2]) < .08);
        p = next;
      }
      assert.equal(p.surface, sign > 0 ? s.to : s.from);
      assert.ok(Math.abs(oakEye(p, 0)[2] - target.height) < 1e-9);
    }
  }
});

test('the same coordinates cannot switch levels at a side rail, void or closed end', () => {
  for (const s of oakFlights) {
    const middle = on(s, 0);
    assert.ok(validOakPose(pose(s.id, middle)));
    assert.equal(oakSurface(middle, [], .23, s.base), null);
    assert.equal(oakSurface(middle, [], .23, s.base + 3.24), null);
    for (const sign of [-1, 1]) {
      assert.equal(oakNext(pose(s.id, on(s, 0, .46 * sign)), on(s, 0, .5 * sign)), null);
      assert.equal(oakNext(pose(sign > 0 ? s.from : s.to, on(s, sign * 2.16)), on(s, sign * 2.1)), null);
    }
  }
  assert.equal(oakSurface([0,0], [], .23, 7.32), null);
  assert.equal(oakRoute(pose('21', [0,-4]), {point: [0,4], height: 7.32}), null);
});

test('flight end clearances and matching cuts retain 2.20 m headroom on either side', () => {
  for (const s of oakFlights) {
    for (const id of [s.from, s.to]) {
      const room = [...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms].find(r => !r.connector && r.id === id);
      const [lo,hi] = s.ns ? room.bounds.slice(2) : room.bounds.slice(0,2), centre = s.ns ? s.y : s.x;
      assert.ok(Math.min(hi - centre, centre - lo) - s.length / 2 >= 1.375);
      assert.ok(room.top - room.base >= 2.2);
    }
  }
});
