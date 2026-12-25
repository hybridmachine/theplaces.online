import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {onOakDeck, CANOPY, CROWN, canopyRooms, oakEye, oakNext, oakRoute, validOakPose, stepOak, highBridgeHeight} from '../shared/oak-rooms.ts';

const pose = (surface: string, x: number, y: number) => ({place: 'treehouse', surface, position: [x, y], yaw: Math.PI / 2, pitch: -.2});

test('both 16 m crossings preserve the visitor’s pitch and agree with the walked deck at each step', () => {
  for (const id of ['24', 'crossing']) {
    const {bounds:[w,e,s,n]} = required(canopyRooms.find(room => room.id === id), id);
    assert.equal(e - w, 16);
    assert.ok(Math.abs(n - s - 1.6) < 1e-8);
    const y = (s + n) / 2;
    assert.equal(highBridgeHeight(-9), CANOPY);
    assert.equal(highBridgeHeight(7), CANOPY);
    assert.equal(highBridgeHeight(-1), CANOPY - .4);
    for (const sign of [1, -1]) {
      let state = pose(id, sign === 1 ? w + .1 : e - .1, y);
      const point = [sign === 1 ? e - .1 : w + .1, y];
      assert.deepEqual(oakRoute(state, {point, height: CANOPY}), [point]);
      for (let i = 0; i < 158; i++) {
        state = stepOak(state, {forward: sign}, 1 / 14);
        const [x,,z] = oakEye(state, 0);
        assert.equal(state.surface, id);
        assert.equal(state.pitch, -.2);
        assert.ok(validOakPose(state, [], .45));
        assert.equal(z, id === '24' ? highBridgeHeight(x) : CANOPY);
      }
      assert.ok(Math.abs(state.position[0] - point[0]) < 1e-8);
    }
    assert.equal(oakNext(pose(id, 0, n - .25), [0, n - .2]), null);
    assert.equal(oakRoute(pose(id, 0, y), {point: [0, y], height: 7.32}), null);
  }
});

test('Crown rail, bench and stair well contain the walk, with the same horizontal position distinct between levels', () => {
  assert.equal(CROWN, 13.8);
  const p = pose('28', -11.5, -4.8);
  assert.ok(validOakPose(p, [], .45));
  assert.ok(validOakPose({...p, surface: '27'}));
  assert.equal(oakRoute(p, {point: [-11.5,-6.1]}), null);
  assert.equal(oakRoute(p, {point: [-10,-2]}), null);
  assert.equal(validOakPose(pose('28', -14.35, -2)), false);
  assert.equal(validOakPose(pose('28', -14.35, -2), ['crownBench']), true);
});

test('climb F and return down G over either bridge, then reverse both walks', () => {
  const routes = [
    [[3.4,-2.25], [11,-2.25], [11,7.3]],
    [[3.4,2.5], [-12,2.5], [-12,9], [7.7,9], [7.7,7.3]],
  ];
  for (const via of routes) for (const reverse of [true, false]) {
    const points = [[-3.8,4.3], [3.4,4.3], ...via, [13.3,7.3], [13.3,9], [7.7,9]];
    if (reverse) points.reverse();
    let state = pose(reverse ? '20' : '21', ...points[0] as [number, number]);
    for (const point of points.slice(1)) {
      const [x,y] = state.position, dx = point[0] - x, dy = point[1] - y;
      const n = Math.ceil(Math.hypot(dx,dy) * 10);
      assert.deepEqual(oakRoute(state, {point}), [point]);
      for (let i = 1; i <= n; i++) {
        const next = [x + dx * i / n, y + dy * i / n];
        const surface = oakNext(state, next, [], .45);
        assert.ok(surface, 'blocked from ' + state.surface + ' at ' + next);
        state = pose(surface, ...next as [number, number]);
      }
    }
    assert.equal(state.surface, reverse ? '21' : '20');
  }
});

test('rain and descriptions distinguish deck connectors from enclosed rooms', () => {
  for (const [id,x,y,outside] of [
    ['02',3.6,-4,false], ['16',-17,-5,true], ['16',-17,-2,false], ['22',11,0,false],
    ['27',-12,1,false], ['27',-12,1.65,true], ['24',-1,9,true], ['28',-8,-2,true]
  ] as const) assert.equal(onOakDeck(pose(id,x,y)), outside, id);
});

test('the east gallery stays open to a 90 cm walker around A in either direction', () => {
  for (let i=-40;i<=39;i++) {
    const from = pose('21',8.3,i/10), to = pose('21',8.3,(i+1)/10);
    assert.equal(oakNext(from, to.position, [], .45), '21');
    assert.equal(oakNext(to, from.position, [], .45), '21');
  }
});
