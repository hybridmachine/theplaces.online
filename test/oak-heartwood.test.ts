import test from 'node:test';
import assert from 'node:assert/strict';
import {CROWN, oakEye, oakNext, oakRoute, validOakPose, stepOak} from '../shared/oak-rooms.ts';
import {niches, spiralPoint, spiralHeight} from '../shared/oak-heartwood.ts';

const pose = (surface: string, position: number[]) => ({place: 'treehouse', surface, position, yaw: 0, pitch: -.35});
const near = (a: number,b: number) => assert.ok(Math.abs(a-b) < 1e-7, a + ' differs from ' + b);

function walk(state: ReturnType<typeof pose>, point: readonly number[]) {
  const [x,y] = state.position;
  const dx = point[0] - x, dy = point[1] - y, length = Math.hypot(dx,dy);
  const n = Math.ceil(length / .08);
  for (let i = 0; i < n; i++) {
    const next = stepOak({...state, yaw: Math.atan2(dx,dy)}, {forward: 1}, length / (1.4*n));
    assert.ok(validOakPose(next), JSON.stringify(next));
    assert.equal(next.pitch, -.35);
    assert.ok(Math.abs(oakEye(next)[2] - oakEye(state)[2]) < .1);
    state = next;
  }
  near(state.position[0],point[0]);
  near(state.position[1],point[1]);
  return state;
}

test('walk 72 sectors down and up, stop at all four landings and retrace the south seam', () => {
  near(CROWN - spiralHeight(72), 21.96);
  for (const offset of [-.1, 0, .1]) {
    let state = walk(pose('02', [offset,-4]), [offset,-1.7]);
    for (let i = 1; i <= 72; i++) {
      state = walk(state, spiralPoint(i));
      near(oakEye(state, 0)[2], spiralHeight(i));
      const niche = niches.find(n => n.step === i);
      if (niche) {
        state = walk(state, spiralPoint(i,3.05));
        assert.equal(state.surface, niche.id);
        near(oakEye(state,0)[2], niche.z);
        state = walk(state, spiralPoint(i));
      }
    }
    state = walk(state, [offset,-3.4]);
    assert.equal(state.surface, '31');
    near(oakEye(state,0)[2], -8.16);
    state = walk(state, [offset,-1.7]);
    for (let i = 71; i >= 0; i--) state = walk(state, spiralPoint(i));
    state = walk(state, [offset,-4]);
    assert.equal(state.surface, '02');
  }
});

test('stair turns are distinct on reload, a tap across the well or to the root door cannot jump levels', () => {
  for (const i of [3,27,51]) {
    const state = pose('30:' + Math.floor(i/24), spiralPoint(i));
    assert.ok(validOakPose(state));
    near(oakEye(state, 0)[2], spiralHeight(i));
    assert.equal(oakRoute(state, {point: spiralPoint(i), height: spiralHeight(i + 24)}), null);
    assert.equal(oakRoute(state, {point: spiralPoint(i+12), height: spiralHeight(i+12)}), null);
    assert.equal(oakRoute(state, {point: [0,-3.2], height: -8.16}), null);
    assert.ok(oakRoute(state, {point: spiralPoint(i+5), height: spiralHeight(i+5)}));
    assert.equal(validOakPose({...state, position:[0,0]}),false);
  }
  assert.equal(oakNext(pose('31',[0,-4.45]), [0,-4.55]), null);
  assert.equal(validOakPose(pose('keeper',[0,-3.6])),false);
  assert.equal(validOakPose(pose('30:3',spiralPoint(72))),false);
});

test('a pick on each visible tread edge keeps the discrete height through landing blends', () => {
  for (let i = 1; i <= 72; i++) {
    for (const offset of [.05,.5,.95]) for (const radius of [1.24,1.7,2.16]) {
      const step = i - offset, point = spiralPoint(step,radius);
      const state = pose('30:' + Math.floor(step / 24), spiralPoint(step - .04,radius));
      assert.ok(validOakPose(state));
      assert.ok(oakRoute(state, {point, height: spiralHeight(i)}));
      assert.equal(oakRoute(state, {point, height: spiralHeight(i + 24)}), null);
    }
  }
});
