import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {tapInput} from '../public/space/tap-walk.ts';
import {flightA, stairPoint, stairCoordinates, oakFlights, oakEye, oakNext, oakRoute, stepOak, validOakPose, oakSurface, upperRooms, oakRooms, canopyRooms, crownRooms} from '../shared/oak-rooms.ts';

const pose = (surface: string, position: number[], yaw: number = 0) => ({place: 'treehouse', surface, position, yaw, pitch: -.18});
const on = (f: (typeof oakFlights)[number], along: number, offset = 0) => stairPoint(f,.5+along/f.length,offset);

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
      const points = required(oakRoute(p, target), 'points');
      if (s.turn) {
        assert.deepEqual(points.at(-1),end);
        for (const q of points) assert.ok(validOakPose(pose(q===end ? (sign>0?s.to:s.from) : s.id,q),[],.45));
      } else assert.deepEqual(points, [end]);
      assert.equal(oakRoute(p, {...target, height: target.height - sign * 3.24}), null);
      for (let i = 0; i < 56; i++) {
        const next = stepOak(p, {forward: sign}, 1 / 14);
        assert.ok(validOakPose(next, [], s.turn ? .23 : .45), s.id + ' ' + JSON.stringify(next));
        assert.equal(next.pitch, p.pitch);
        assert.ok(sign * (oakEye(next)[2] - oakEye(p)[2]) >= -1e-10);
        assert.ok(Math.abs(oakEye(next)[2] - oakEye(p)[2]) < (s.turn ? .1 : .08));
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
      const room = required([...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms].find(r => !r.connector && r.id === id), 'room');
      const [lo,hi] = s.ns ? room.bounds.slice(2) : room.bounds.slice(0,2), centre = s.ns ? s.y : s.x;
      assert.ok(Math.min(hi - centre, centre - lo) - s.length / 2 >= 1.375);
      assert.ok(room.top - room.base >= 2.2);
    }
  }
});

test('A fans across a continuous 90 cm path with legal approaches and no side exit', () => {
  const f = flightA;
  for (const side of [-.24,0,.24]) for (const sign of [-1,1]) {
    let p = pose(sign>0 ? f.from : f.to,stairPoint(f,sign>0 ? -.01 : 1.01,side));
    for (let i=0; i<=100; i++) {
      const t = (sign>0 ? i : 100-i)/100;
      const point = stairPoint(f,t,side), [u,v] = stairCoordinates(point);
      assert.ok(Math.abs(t-u)<1e-9 && Math.abs(side-v)<1e-9);
      assert.equal(oakNext(p,point,[],.45),'A');
      p=pose('A',point);
      assert.ok(Math.abs(oakEye(p,0)[2]-(f.base+t*3.24))<1e-9);
      for (const edge of [-1,1]) {
        assert.equal(oakNext(pose('A',stairPoint(f,t,edge*.46)),stairPoint(f,t,edge*.5)),null);
      }
    }
    assert.equal(oakNext(p,stairPoint(f,sign>0 ? 1.01 : -.01,side),[],.45),sign>0 ? f.to : f.from);
  }
});

test('tapping from the entrance or either landing follows A to every tread and the opposite floor', () => {
  const f = flightA;
  for (const surface of ['01',f.from,f.to]) for (let i=1;i<=f.rises;i++) {
    const up=surface!==f.to;
    let p=pose(surface,surface==='01' ? [4,-5.93] : stairPoint(f,up ? -.15 : 1.15),.37);
    const t = i===f.rises ? (up ? 1.15 : -.15) : (i-.5)/(f.rises-1);
    const point=stairPoint(f,t,.16);
    const height=f.base+(i===f.rises && !up ? 0 : i)*f.rise;
    const route={points:required(oakRoute(p,{point,height}), 'stair route')};
    assert.ok(route.points);
    if(surface==='01') assert.deepEqual(route.points[1],stairPoint(f,0));
    for (let frame=0;frame<240;frame++) {
      const input=tapInput(route,p,1/30);
      if (!input) break;
      p=stepOak(p,input,1/30);
      assert.ok(validOakPose(p,[],.45));
    }
    assert.ok(Math.hypot(p.position[0]-point[0],p.position[1]-point[1])<.035);
    assert.equal(p.surface,i===f.rises ? (up ? f.to : f.from) : 'A');
  }
});
