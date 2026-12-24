import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createDecks} from '../public/space/ship/decks.ts';
import {ACTIONS,DECKS,DESTINATIONS,FLIGHTS,OBSTACLES,OPENINGS,STEPS,deckHeight,halfWidth,roomAt} from '../shared/ship-plan.ts';
import {sections} from '../scripts/ship-sections.ts';

test('The frozen ship plan keeps stations inside the fitted shell and connects every room',()=>{
  const frozen=(x: unknown)=>{
    if(x && typeof x==='object') {
      assert.ok(Object.isFrozen(x));
      Object.values(x).forEach(frozen);
    }
  };
  [DECKS,FLIGHTS,OBSTACLES,OPENINGS,STEPS,DESTINATIONS,ACTIONS].forEach(frozen);
  for(const list of [FLIGHTS,OBSTACLES,OPENINGS,DESTINATIONS,ACTIONS])
    assert.equal(new Set(list.map(e=>e.id)).size,list.length);
  for(const deck of Object.values(DECKS)) {
    for(const [s,p] of deck.polygon) assert.ok(Math.abs(Math.abs(p)-halfWidth(deck.id,s))<1e-8);
  }
  for(const o of OBSTACLES) {
    assert.ok(o.s1>o.s0 && o.p1>o.p0 && o.height>0);
    const inset = o.kind==='wall' ? .015 : 0; // bulkhead ends let into the sloping lining
    for(const s of [o.s0,o.s1]) assert.ok(Math.max(-o.p0,o.p1)<=halfWidth(o.surface,s)+inset,o.id);
  }
  const connected=new Set(['02']);
  for(const cell of connected) for(const o of OPENINGS){
    if(o.kind==='window'||o.kind==='well') continue;
    if(o.from===cell) connected.add(o.to);
    if(o.to===cell) connected.add(o.from);
  }
  for(const d of DESTINATIONS){
    assert.equal(roomAt(d.surface,d.position),d.id);
    assert.ok(connected.has(d.id));
  }
});

test('Each reversing stair is a paired, guarded flight with 13 rises and a clear turning landing',()=>{
  for(const upper of FLIGHTS.filter(f=>f.top==='weather')){
    const lower=required(FLIGHTS.find(f=>f.id===upper.id[0]+'-lower'), 'lower');
    assert.equal(lower.top,upper.bottom);
    assert.equal(lower.s0,upper.s1);
    assert.equal(lower.s1,upper.s0);
    assert.ok(lower.p0-upper.p1>=.12);
    for(const f of [upper,lower]){
      const cut=required(OPENINGS.find(o=>o.id===required(f, 'f').id), 'cut');
      assert.equal(required(f, 'f').rises,13);
      assert.equal(required(f, 'f').treads.length,required(f, 'f').rises-1);
      assert.ok(Math.abs(required(f, 'f').going-.23)<1e-10);
      assert.ok(Math.abs(required(f, 'f').rise*required(f, 'f').rises-2.45)<1e-10);
      assert.ok(cut.s0<=Math.min(required(f, 'f').s0,required(f, 'f').s1) && cut.s1>=Math.max(required(f, 'f').s0,required(f, 'f').s1));
      assert.equal(cut.surface,required(f, 'f').top);
      for(const [i,t] of required(f, 'f').treads.entries()){
        assert.ok(Math.abs(t.h-(DECKS[required(f, 'f').top].h-(i+1)*required(f, 'f').rise))<1e-7);
        assert.ok(Math.abs(t.s1-t.s0-required(f, 'f').going)<1e-7);
      }
    }
  }
});

test('The built stair opening clears a 0.90 m visitor over the whole descent including the exit lip',t=>{
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  decks.scene.updateMatrixWorld();
  const ray=new THREE.Raycaster();
  ray.ray.direction.set(0,1,0);
  for(const f of FLIGHTS){
    const d=Math.sign(f.s1-f.s0);
    for(let i=0;i<=48;i++){
      const s=f.s0+(f.s1-f.s0)*i/48;
      const h=deckHeight(f.id,s);
      for(const [along,side] of [[0,0],[0,.449],[0,-.449],[.45,0],[.315,.315],[.315,-.315]]){
        // At the leading corners, check the higher tread as well as the ramp.
        const tread=f.treads[Math.min(11,Math.floor(i/4))];
        const base=Math.max(h,tread.h);
        ray.ray.origin.set(s+d*along,base+.21,-(f.p0+f.p1)/2-side);
        ray.far=2.1-.21;
        const hit=ray.intersectObjects(decks.scene.children)[0];
        assert.ok(!hit,`${f.id} at ${s}, overhead ${hit?.object.name} at ${hit?.point.y}`);
      }
    }
  }
});

test('The ship clears body and eye slices, door openings, full drawer travel and both anchor stops',()=>{
  const r=sections();
  assert.ok(r.samples>=10_000);
  assert.equal(r.travel.states,21);
  assert.ok(r.travel.fittings.includes('anchor'));
  assert.deepEqual(r.mastCuts.map(c=>c.station),[7.8,18.6,30]);
  for(const c of r.mastCuts) {
    assert.equal(c.levels.length,3);
    assert.ok(c.levels.every(l=>l.starboard>=1.2 && l.beam>2*l.starboard+c.diameter));
  }
  assert.deepEqual(r.rig.extremes.map(e=>e.angle),[.28,.72]);
  assert.ok(r.rig.extremes.every(e=>e.weather>=2.10 && e.lookout>=2.10));
  assert.equal(r.minimumDoor,1.3);
  assert.equal(r.minimumUnderBeam,2.2);
  assert.ok(r.flights.every(f=>f.minimumBelowSlab>=2.10));
  assert.ok(r.flood.every(f=>f.destinations.length===13 && f.actions.length===ACTIONS.length));
});
