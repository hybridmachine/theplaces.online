import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ACTIONS, DESTINATIONS, FLIGHTS, OBSTACLES, OPENINGS, deckHeight} from '../shared/ship-plan.ts';
import {stepShip, shipEye, shipGroundHeight, validShipPose, restoreShipPose, canClimb,
  climbShip, shipFlood, shipRoute} from '../shared/ship-walk.ts';
import {WALK} from '../shared/walker.ts';

const at = (surface: string, s: number, p: number) => ({surface,position:[s,p],yaw:0,pitch:0});
const action = (id: string) => ACTIONS.find(a => a.id===id);
const knot = required(action('knot'), 'knot');
const lane = (f: (typeof FLIGHTS)[number]) => (f.p0+f.p1)/2;
const direction = (f: (typeof FLIGHTS)[number]) => Math.sign(f.s1-f.s0);
const landing = (f: (typeof FLIGHTS)[number], upper: boolean) => upper
  ? at(f.top,f.s0-direction(f)*.6,lane(f)) : at(f.bottom,f.s1+direction(f)*.6,lane(f));
const near = (a: number,b: number) => assert.ok(Math.abs(a-b)<1e-6, a+' vs '+b);

// Walk to each point through the actual movement function. Do not warp to
// the expected surface or force an end height on crossing a threshold.
function walk(start: import('../shared/ship-walk.ts').ShipPose,target: import('../shared/ship-walk.ts').ShipPoint,r: number=.25) {
  const dx = target.position[0]-start.position[0], dy = target.position[1]-start.position[1];
  const len = Math.hypot(dx,dy);
  const n = Math.ceil(len/(WALK.fast*WALK.maxStep));
  let state = start;
  for (let i=0; i<n; i++) {
    const previous = shipGroundHeight(state);
    const {yaw} = state;
    state = stepShip(state,{forward:(dx*Math.sin(yaw)+dy*Math.cos(yaw))/len,
      strafe:(dx*Math.cos(yaw)-dy*Math.sin(yaw))/len,fast:true},len/n/WALK.fast,r);
    assert.ok(validShipPose(state,r));
    assert.ok(Math.abs(shipGroundHeight(state)-previous) < .24);
  }
  near(target.position[0],state.position[0]);
  near(target.position[1],state.position[1]);
  assert.equal(state.surface,target.surface);
  return state;
}

for (const r of [.25,.45]) test('All 13 stations and every action are reachable with diameter '+2*r+' m', () => {
  const flood = shipFlood(r);
  assert.equal(DESTINATIONS.length,13);
  assert.deepEqual(flood.reached,DESTINATIONS.map(d=>d.id));
  assert.deepEqual(flood.actions,ACTIONS.map(a=>a.id));
  const doors = OPENINGS.filter(o=>o.kind==='door').map(o => at(o.surface,(o.s0+o.s1)/2,(o.p0+o.p1)/2));
  for (const goal of [...DESTINATIONS,...ACTIONS,...doors]) {
    const path = required(flood.pathTo(goal), 'path');
    let current = restoreShipPose(knot);
    for (const step of path) {
      if (step.surface==='lookout' && current.surface!=='lookout') {
        assert.ok(canClimb(current));
        current = climbShip(current);
      }
      current = walk(current,step,r);
    }
    assert.equal(current.surface,goal.surface);
  }
});

test('The lookout is reached only by an explicit, reversible climb at the mast', () => {
  const base = required(action('climb'), 'base'), top = required(action('descend'), 'top');
  assert.ok(canClimb(base));
  assert.deepEqual(climbShip(base),restoreShipPose(top));
  assert.deepEqual(climbShip(climbShip(base)),restoreShipPose(base));
  assert.equal(canClimb(knot),false);
  assert.equal(climbShip(knot),knot);
  assert.equal(shipRoute(base,top),null);
  assert.equal(shipRoute(top,base),null);
  near(shipEye(top)[2],deckHeight('lookout',top.position[0])+1.60);
});

test('Both directions on every flight use the same ramp, tread picks and reversible seams', () => {
  assert.equal(FLIGHTS.length,4);
  for (const f of FLIGHTS) {
    assert.equal(validShipPose(at(f.top,f.cutEnd,lane(f))),false);
    assert.equal(validShipPose(at(f.bottom,f.cutEnd,lane(f))),true);
  }
  for (const f of FLIGHTS) for (const down of [true,false]) {
    const start = landing(f,down), goal = landing(f,!down);
    const middle = at(f.id,(f.s0+f.s1)/2,lane(f));
    assert.equal(shipRoute(start,goal),null);
    const mid = walk(start,middle);
    near(shipGroundHeight(mid),(deckHeight(f.top,f.s0)+deckHeight(f.bottom,f.s1))/2);
    near(shipEye(mid)[2],shipGroundHeight(mid)+1.6);
    assert.deepEqual(restoreShipPose(JSON.parse(JSON.stringify(mid))),mid);
    walk(mid,start);
    walk(mid,goal);
    for (const t of f.treads) {
      const target = {...at(f.id,(t.s0+t.s1)/2,lane(f)),height:t.h};
      const route = shipRoute(start,target);
      assert.ok(route, f.id+' tread '+target.position);
      route.reduce<import('../shared/ship-walk.ts').ShipPose>((s,next)=>walk(s,next),start);
      assert.equal(shipRoute(start,{...target,height:t.h+2.45}),null);
    }
    assert.ok(shipRoute(mid,goal));
    assert.equal(validShipPose({...mid,surface:f.top}),false);
    assert.equal(validShipPose({...mid,surface:f.bottom}),false);
    assert.equal(validShipPose({...mid,surface:required(FLIGHTS.find(o=>o.id!==f.id), 'FLIGHTS entry').id}),false);
  }
});

test('Fast diagonal entries cannot cross the side rails or change floors through the stair back', () => {
  for (const f of FLIGHTS) for (const down of [true,false]) {
    const d = direction(f)*(down?1:-1), edge = down ? f.s0 : f.s1;
    const start = at(down?f.top:f.bottom,edge-d*.08,lane(f)-.08);
    assert.ok(validShipPose(start));
    const next = stepShip(start,{strafe:d,forward:1,fast:true},.1);
    assert.equal(next.surface,f.id);
    const mid = at(f.id,(f.s0+f.s1)/2,lane(f));
    for (const forward of [-1,1]) {
      let pose = mid;
      for (let i=0; i<10; i++) pose = stepShip(pose,{forward,fast:true},.1);
      assert.equal(pose.surface,f.id);
      assert.ok(validShipPose(pose));
      assert.ok(pose.position[1]>=f.p0+.25-1e-8 && pose.position[1]<=f.p1-.25+1e-8);
    }
    // From the wrong level, even a clear-looking tread cannot be picked.
    const wrong = down ? 'hold' : 'weather';
    assert.equal(shipRoute({...start,surface:wrong},mid),null);
  }
});

test('A corrupt save falls back to the knot and a valid overlapping position keeps its floor', () => {
  const safe = restoreShipPose(knot);
  for (const saved of [null,{},false,{...safe,yaw:NaN},{...safe,pitch:3},
      {...safe,surface:'__proto__'},{...safe,surface:'constructor'},{...safe,position:Array(2)},
      {...safe,surface:'toString'},{...safe,position:[Infinity,0]}, {...safe,position:[500,0]}]) {
    assert.equal(validShipPose(saved),false);
    assert.deepEqual(restoreShipPose(saved),safe);
  }
  const levels = ['weather','living','hold'].map(surface=>at(surface,12,-1.4));
  for (const state of levels) {
    assert.ok(validShipPose(state));
    assert.deepEqual(restoreShipPose(JSON.parse(JSON.stringify(state))),state);
    for (const other of levels) if (other!==state) assert.equal(shipRoute(state,other),null);
  }
  for (const o of OBSTACLES) {
    const center = at(o.surface,(o.s0+o.s1)/2,(o.p0+o.p1)/2);
    assert.equal(validShipPose(center),false,o.id);
    assert.equal(shipRoute(safe,center),null);
  }
});

// Straight walks in the starboard bypass meet each companionway at right
// angles. Turning on the level living-deck landing switches to its other lane.
function companionway(letter: string) {
  const points = [];
  for (const half of ['upper','lower']) {
    const flight = required(FLIGHTS.find(f=>f.id===letter+'-'+half), 'flight');
    points.push(landing(flight,true),at(flight.id,(flight.s0+flight.s1)/2,lane(flight)),landing(flight,false));
  }
  const s = letter==='A'?6.35:31.4;
  points[0].position[0] = required(points.at(-1), 'at result').position[0] = s;
  return [at('weather',s,-1.4),...points,at('hold',s,-1.4)];
}

test('Complete continuous circuits go down A, up B, and back along the reverse path', () => {
  const beside = at('weather',knot.position[0],-1.4);
  const path = [knot,beside,...companionway('A'),...companionway('B').reverse(),beside,knot];
  for (const r of [.25,.45]) {
    let state = restoreShipPose(knot);
    for (const goal of [...path,...path.toReversed()]) {
      const route = shipRoute(state,goal,r);
      assert.ok(route, 'Blocked on '+state.surface+' '+state.position+' to '+required(goal, 'goal').surface+' '+required(goal, 'goal').position);
      for (const point of route) state = walk(state,point,r);
    }
    assert.equal(state.surface,'weather');
    near(state.position[0],knot.position[0]);
    near(state.position[1],knot.position[1]);
  }
});

test('Full drawer and anchor travel stays fenced off and leaves a route past the fittings', () => {
  // Both endpoints and all intermediate states stay inside the reserved
  // rectangle. No walker position has to move as a result of a state change.
  const moving = OBSTACLES.filter(o=>o.travel);
  assert.ok(moving.some(o=>o.travel==='drawer') && moving.some(o=>o.travel==='anchor'));
  for (const o of moving) for (const s of [o.s0,o.s1]) for (const p of [o.p0,o.p1]) {
    assert.equal(validShipPose(at(o.surface,s,p)),false,o.id);
  }
  for (const surface of ['living','hold']) {
    const from = at(surface,8,-1.4), to = at(surface,30,-1.4);
    assert.ok(shipRoute(from,to,.45));
    walk(from,to,.45);
  }
  const from = at('weather',33,-1.4), to = at('weather',36,-1.4);
  assert.ok(shipRoute(from,to,.45));
  walk(from,to,.45);
});
