import {readFileSync} from 'node:fs';
import {isRecord, hasKey, required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBirdState,birdFixture,BIRD_ID,sampleBird,birdProgress} from '../shared/bird.ts';
import {LAKESIDE_BIRD} from '../shared/lakeside-bird.ts';
import {birdPose} from '../shared/world.ts';
function cases(){
  const out=[],{locations,routes}=LAKESIDE_BIRD;
  for(const name of ['Oak perch','Sheltered bird','Roof perch','Oak flight','Shelter flight','Roof flight','nope']){
    const f=birdFixture(name);if(!f)continue;
    for(const rm of [false,true])for(const at of f.state.pending?[0,2000,f.state.pending.end]:[0])out.push({id:`fixture ${name} at ${at} rm ${rm}`,state:f.state,action:null,now:at,rm});
  }
  for(const id of Object.keys(locations)){
    assert.ok(hasKey(locations, id));
    const s=createBirdState(0,false);s.locationId=id;s.direction=id==='nest'?-1:locations[id].direction;
    out.push({id:`settled ${id}`,state:s,action:null,now:5000,rm:false});
    out.push({id:`settled ${id} rm`,state:s,action:null,now:5000,rm:true});
  }
  for(const [rid,r] of Object.entries(routes))for(const t of [0,.25,.5,1]){
    const s=createBirdState(0,false);s.locationId=r.from;s.direction=1;
    s.pending={id:'x',actor:BIRD_ID,rulesVersion:1,kind:'flight',from:r.from,to:r.to,routeId:rid,routeVersion:1,start:1000,end:1000+r.durationMs,phaseSeed:1.3};
    for(const rm of [false,true])out.push({id:`route ${rid} t ${t} rm ${rm}`,state:s,action:null,now:1000+t*r.durationMs,rm});
  }
  {const s=createBirdState(0,false);s.locationId='oak-perch';s.direction=1;
   s.pending={id:'c',actor:BIRD_ID,rulesVersion:1,kind:'call',from:'oak-perch',to:'oak-perch',start:1000,end:1000+5600,phaseSeed:.5,phrase:'oak-phrase-1',phraseStart:6000};
   out.push({id:'call',state:s,action:null,now:7000,rm:false});}
  {const s=createBirdState(0,false);s.locationId='oak-perch';s.direction=1;
   s.pending={id:'x',actor:BIRD_ID,rulesVersion:1,kind:'flight',from:'oak-perch',to:'roof-perch',routeId:'oak-perch:roof-perch',routeVersion:1,start:1000,end:1000+routes['oak-perch:roof-perch'].durationMs,phaseSeed:1.3};
   out.push({id:'before start',state:s,action:null,now:500,rm:false});}
  const c=createBirdState(0,true);
  for(const rm of [false,true]){
    out.push({id:`construction none rm ${rm}`,state:c,action:null,now:3000,rm});
    for(const t of [0,.2,.44,.5,.57,.8,1]){const a={start:1000,end:17000};out.push({id:`construction t ${t} rm ${rm}`,state:c,action:a,now:1000+t*16000,rm});}
  }
  out.push({id:'invalid',state:{...c,id:'bad'},action:null,now:0,rm:false});
  out.push({id:'null state',state:null,action:null,now:0,rm:false});
  return out;
}
const poses=()=>[0,.1,.2,.3,.44,.5,.57,.8,.99,1].map(t=>({t:t as number | string,pose:birdPose({start:1000,end:17000},1000+t*16000)})).concat([{t:'none',pose:birdPose(null,0)}]);

import {lifeLayout, birdPlace} from '../shared/lakeside-life.ts';

// Captured from sampleBird and birdPose before they were rewritten on top of birdProgress; they must not change.
const baseline: unknown = JSON.parse(readFileSync(new URL('./bird-progress.json', import.meta.url), 'utf8'));
assert.ok(isRecord(baseline) && isRecord(baseline.samples) && isRecord(baseline.poses));
const {samples: EXPECTED, poses: POSES} = baseline;
const L = lifeLayout(), BIRD = L.bird;
const norm = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

test('sampleBird and birdPose give exactly what they gave before the refactor', () => {
  for (const c of cases()) {
    assert.ok(hasKey(EXPECTED, c.id));
    assert.deepStrictEqual(norm(sampleBird(c.state, c.action, c.now, {reducedMotion: c.rm})), EXPECTED[c.id], c.id);
  }
  for (const x of poses()) {
    const key = String(x.t);
    assert.ok(hasKey(POSES, key));
    assert.deepStrictEqual(norm(x.pose), POSES[key], `pose ${x.t}`);
  }
});
test('birdProgress says which kind of place the bird is at', () => {
  const by = Object.fromEntries(cases().map(c => [c.id, birdProgress(c.state, c.action, c.now, {reducedMotion: c.rm})]));
  assert.equal(by['null state'], null); assert.equal(by.invalid, null);
  assert.deepStrictEqual(by['settled oak-perch'], {kind: 'settled', locationId: 'oak-perch', direction: 1});
  assert.equal(required(by['call'], 'fixture').kind, 'settled'); assert.equal(required(by['before start'], 'fixture').kind, 'settled');
  assert.equal(required(by['route oak-perch:roof-perch t 0.5 rm true'], 'fixture').kind, 'settled');
  for (const [id, p] of Object.entries(by)) if (id.startsWith('route ') && id.endsWith('rm false')) {
    assert.ok(p); assert.equal(p.kind, 'route', id); assert.equal(p.u, p.t * p.t * (3 - 2 * p.t), id);
    assert.equal(p.routeId, id.split(' ')[1]); assert.equal(`${p.from}:${p.to}`, p.routeId);
  }
  assert.equal(required(by['construction none rm false'], 'fixture').kind, 'settled'); assert.equal(required(by['construction none rm false'], 'fixture').locationId, 'nest');
  assert.equal(required(by['construction t 0.5 rm true'], 'fixture').kind, 'settled');
  const f = required(by['construction t 0.5 rm false'], 'f'); assert.equal(f.kind, 'forage'); assert.equal(f.t, .5); assert.equal(f.pick, 3); assert.equal(f.flying, false); assert.equal(f.carrying, false);
  const carrying = by['construction t 0.8 rm false'], flying = by['construction t 0.2 rm false'];
  assert.ok(carrying?.kind === 'forage' && flying?.kind === 'forage');
  assert.equal(carrying.carrying, true);
  assert.equal(flying.flying, true);
});
test('birdPlace puts the bird in the yard', () => {
  const state = (id: string, rm: boolean = false) => cases().find(c => c.id === id), prog = (id: string) => { const c = required(state(id), 'c'); return birdProgress(c.state, c.action, c.now, {reducedMotion: c.rm}); };
  assert.equal(birdPlace(null, L), null);
  const perch = required(birdPlace({kind: 'settled', locationId: 'oak-perch', direction: 1}, L), 'perch');
  assert.deepStrictEqual(perch.position, BIRD.locations['oak-perch'].point); assert.equal(perch.heading, BIRD.locations['oak-perch'].facing);
  assert.equal(perch.flying, false); assert.equal(perch.climb, 0);
  for (const [id, r] of Object.entries(BIRD.routes)) {
    const at = (u: number) => birdPlace({kind: 'route', routeId: id, from: r.from, to: r.to, t: u, u, wingPhase: 2}, L);
    for (const e of [0, 1]) for (let d = 0; d < 3; d++) assert.ok(Math.abs(required(at(e), 'at result').position[d] - r.points[e ? 3 : 0][d]) < 1e-12, id);
    assert.equal(required(at(0), 'at result').flying, false); assert.equal(required(at(.5), 'at result').flying, true); assert.equal(required(at(.5), 'at result').wingPhase, 2);
    const a = BIRD.locations[r.from].point, b = BIRD.locations[r.to].point, want = Math.atan2(b[0] - a[0], b[1] - a[1]);
    let off = Math.abs(required(at(.5), 'at result').heading - want) % (2 * Math.PI); if (off > Math.PI) off = 2 * Math.PI - off;
    assert.ok(off < Math.PI / 2, `${id} heads ${off}`);
  }
  const ground = required(birdPlace(prog('construction t 0.5 rm false'), L), 'ground');
  assert.deepStrictEqual(ground.position, BIRD.forage.points[3]); assert.equal(ground.flying, false); assert.equal(ground.carrying, false);
  const out = required(birdPlace(prog('construction t 0.2 rm false'), L), 'out'), back = required(birdPlace(prog('construction t 0.8 rm false'), L), 'back');
  assert.equal(out.flying, true); assert.equal(back.carrying, true);
  assert.equal(birdPlace({kind: 'route', routeId: 'nope', from: 'nest', to: 'oak-perch', t: .5, u: .5, wingPhase: 0}, L), null);
});
