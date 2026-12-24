import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {SHIP_DIMS,recipeToShip,BOTTLE_PROFILE} from '../shared/lakeside-ship.ts';
import {ACTIONS,DESTINATIONS,OBSTACLES} from '../shared/ship-plan.ts';
import {well,centre,guide,stopDepth,maxDepth} from '../shared/ship-sounding.ts';
import {depthView,soundingView,soundingTarget} from '../public/space/ship/sounding.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {toThree} from '../public/space/geometry.ts';

const vec=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
const bounds=(m: THREE.Object3D)=>new THREE.Box3().setFromObject(m,true);
const mid=(m: THREE.Object3D)=>bounds(m).getCenter(new THREE.Vector3());
const near=(a: number,b: number)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);

function build(t: import('node:test').TestContext) {
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const parts: Record<string, import('three').Mesh>={};
  for (const m of decks.scene.children) {
    const part=m.userData.shipPart;
    if(part.startsWith('sounding-')) parts[part.slice(9)]=meshOf(m);
  }
  function set(depth: number,actions: Partial<ReturnType<typeof import('../shared/ship-actions.ts').shipActions>>={},frame: object={}) {
    decks.update({...frame,actions:{depth,...actions}});
    decks.scene.updateMatrixWorld();
  }
  function ray(eye: THREE.Vector3,target: THREE.Vector3) {
    const r=new THREE.Raycaster(eye,target.clone().sub(eye).normalize());
    return r.intersectObjects(decks.scene.children.filter((m: THREE.Object3D)=>m.visible));
  }
  return {set,ray,parts};
}

test('the guide sounds the local inner glass and only the reflection pays out past it',t=>{
  const rings=BOTTLE_PROFILE.map(([r,x])=>recipeToShip([x,r,0]));
  const i=rings.findIndex(([s])=>s>guide[0]);
  const [a,r]=rings[i-1],[b,q]=rings[i];
  const radius=r+(q-r)*(guide[0]-a)/(b-a);
  near(Math.hypot(well.h-stopDepth-SHIP_DIMS.axis,guide[1]),radius);
  near(maxDepth-stopDepth,9*1.8288);
  const {parts,set}=build(t);
  const {drum,knot,tally,stop,line,lead,double,filament}=parts;
  const o=required(OBSTACLES.find(o=>o.id==='reel'), 'o');
  set(0);
  const home=mid(knot),pointer=mid(tally);
  let physical=Infinity,virtual=Infinity;
  for(let i=0;i<=20;i++){
    const depth=i<10?i*stopDepth/10:stopDepth+(maxDepth-stopDepth)*(i-10)/10;
    set(depth);
    const b=bounds(drum);
    assert.ok(b.min.x>=o.s0 && b.max.x<=o.s1 && b.min.z>=-o.p1 && b.max.z<=-o.p0);
    assert.ok(b.min.y>=o.h && b.max.y<=o.h+o.height);
    assert.ok(bounds(lead).max.y>bounds(line).min.y);
    assert.equal(stop.visible,i>=10);
    assert.equal(double.visible,i>10);
    assert.equal(filament.visible,double.visible);
    if(i<=10) {
      assert.ok(mid(lead).y<physical);
      physical=mid(lead).y;
      near(mid(tally).z,pointer.z);
    } else {
      near(mid(lead).y,physical);
      assert.ok(mid(double).y<virtual && mid(tally).z<pointer.z);
      virtual=mid(double).y;
      near(filament.position.y,bounds(lead).min.y);
      assert.ok(bounds(double).max.y>bounds(filament).min.y);
    }
  }
  near(bounds(lead).min.y,mid(stop).y);
  assert.ok(mid(knot).y<home.y-.25);
  set(stopDepth,{tremor:.5});
  assert.ok(mid(lead).y>physical);
  set(stopDepth,{tremor:.5},{reducedMotion:true});
  near(mid(lead).y,physical);
  set(0);
  near(mid(knot).distanceTo(home),0);
  assert.ok(!double.visible && !stop.visible);
});

test('the sight volume clips at the bezel and keeps each lead clear of the painted sea bed',t=>{
  const {set,parts,ray}=build(t);
  set(maxDepth);
  for(const [s,p,h] of [depthView,[34.51,.35,-3.49],[34.37,-.14,-3.58]]) {
    for(const part of [parts.lead,parts.double]) {
      const [first,second]=ray(vec([s,p,h]),mid(part));
      assert.equal(first.object.name,part.name);
      assert.ok(second.distance-first.distance>1e-5);
    }
  }
  for(const sign of [-1,1]) {
    const eye=vec([centre+sign*1.2,.06,well.h+.56]);
    assert.equal(ray(eye,mid(parts.double))[0].object.userData.shipSurface,'hold');
    for(const r of [.585,.629,.676]){
      const target=vec([centre+sign*r,.021,well.h]);
      const [first,second]=ray(eye,target);
      near(first.point.distanceTo(target),0);
      assert.ok(!second || second.distance-first.distance>1e-5);
    }
  }
  const [s,p,h,yaw,pitch]=depthView;
  const camera=new THREE.PerspectiveCamera(75,.46,.04,120);
  camera.position.copy(vec([s,p,h]));
  camera.rotation.set(pitch,-yaw,0,'YXZ');camera.updateMatrixWorld();
  const real=mid(parts.lead).project(camera),ghost=mid(parts.double).project(camera);
  assert.ok(real.y-ghost.y>.19 && ghost.y>-.31 && Math.abs(ghost.x)<.3);
  const reel=ray(vec(soundingView),mid(parts.tally))[0];
  assert.equal(reel.object.name,parts.tally.name);
  for(const {position:[x,y]} of [required(ACTIONS.find(a=>a.id==='sound'), 'ship action'),required(DESTINATIONS.find(a=>a.id==='13'), 'destination')])
    assert.ok(Math.hypot(x-soundingTarget.at[0],y-soundingTarget.at[1])<=soundingTarget.reach);
});

test('the shoal follows the second line and rises against the pane when hauled back',t=>{
  const {set,parts}=build(t);
  for(const group of [parts.shoal,parts.school]){
    set(maxDepth);
    const deep=mid(group).y;
    set(stopDepth);
    const up=mid(group).y;
    assert.ok(up>deep);
    set(stopDepth,{shoal:1},{motionSeconds:2});
    assert.ok(mid(group).y>up && bounds(group).max.y<well.h);
    set(stopDepth,{shoal:1},{motionSeconds:5,reducedMotion:true});
    near(mid(group).y,up);
  }
});
