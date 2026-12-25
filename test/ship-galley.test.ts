import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {ACTIONS,DESTINATIONS,OPENINGS} from '../shared/ship-plan.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {teaView,serveView,teaTarget} from '../public/space/ship/galley.ts';
import {toThree} from '../public/space/geometry.ts';

const vec=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
const bounds=(m: THREE.Object3D)=>new THREE.Box3().setFromObject(m,true);
const near=(a: number,b: number)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
function galley(t: import('node:test').TestContext) {
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const part=(name: string)=>meshOf(decks.scene.children.find((m: THREE.Object3D)=>m.userData.shipPart==='galley'+name));
  function set(actions: Partial<ReturnType<typeof import('../shared/ship-actions.ts').shipActions>>,frame: object={}) {
    decks.update({actions,...frame});
    decks.scene.updateMatrixWorld();
  }
  return {set,decks,tea:part('Tea'),pot:part('Tray'),flow:part('Flow'),vapour:part('Steam'),kettle:part('Kettle')};
}

test('the spout tips over the white pot, the stream meets the rising tea and the two brews differ',t=>{
  const {set,tea,kettle,vapour,flow,decks}=galley(t);
  set({},{motionSeconds:1});
  const home=kettle.matrix.clone(),steam=vapour.matrix.clone();
  assert.ok(!tea.visible && !flow.visible);
  set({},{motionSeconds:3});
  assert.ok(!steam.equals(vapour.matrix));
  let previous=-Infinity;
  for(const pour of [.26,.4,.6,.74]){
    set({pour});
    assert.ok(flow.visible && tea.visible && kettle.rotation.z>.6);
    const stream=bounds(flow), water=bounds(tea);
    near(stream.max.y,vapour.position.y);
    near(stream.min.y,water.max.y);
    assert.ok(water.min.y>previous);
    previous=water.min.y;
    const centre=stream.getCenter(new THREE.Vector3());
    near(centre.x,vapour.position.x);
    near(centre.z,vapour.position.z);
  }
  set({pour:1,brew:'orange'},{motionSeconds:1,reducedMotion:true});
  assert.ok(!flow.visible && home.equals(kettle.matrix));
  const orange=tea.geometry.attributes.color.array.slice(), still=vapour.matrix.clone();
  decks.fallBack();
  set({pour:1,brew:'mint'},{motionSeconds:3,reducedMotion:true});
  assert.notDeepEqual(tea.geometry.attributes.color.array,orange);
  assert.ok(still.equals(vapour.matrix));
});

test('one tray moves through the clear hatch and carries the same tea into the mess',t=>{
  const {set,tea,pot,decks}=galley(t);
  const hatch=required(OPENINGS.find(o=>o.id==='serving'), 'hatch');
  assert.equal(decks.scene.children.filter((m: THREE.Object3D)=>m.userData.shipPart==='galleyTray').length,1);
  let previous=Infinity;
  for(let i=0;i<=20;i++){
    set({pour:1,tray:i/20});
    const b=bounds(pot);
    assert.ok(-b.min.z<hatch.p1 && -b.max.z>hatch.p0);
    near(b.min.y,hatch.h);
    assert.ok(b.max.y<hatch.h+hatch.height);
    assert.ok(b.containsBox(bounds(tea)));
    const x=bounds(tea).getCenter(new THREE.Vector3()).x;
    assert.ok(x<previous);
    if(i===0) assert.ok(x>hatch.s1);
    if(i===20) assert.ok(x<hatch.s0);
    previous=x;
  }
  for(const view of [teaView,serveView,[22.21,3.45,-1.12,Math.PI/2,-.33]]) {
    const [s,p,h,yaw,pitch]=view;
    const camera=new THREE.PerspectiveCamera(75,.46,.04,120);
    camera.rotation.set(pitch,-yaw,0,'YXZ');
    camera.position.copy(vec([s,p,h]));camera.updateMatrixWorld();
    set({pour:1,tray:view===teaView?0:1},{pose:{surface:'living',position:[s,p]},camera});
    assert.ok(pot.visible && tea.visible);
    const centre=bounds(tea).getCenter(new THREE.Vector3());
    const ndc=centre.clone().project(camera);
    assert.ok(Math.abs(ndc.x)<1 && Math.abs(ndc.y)<1);
    const ray=new THREE.Raycaster(camera.position,centre.sub(camera.position).normalize());
    const [first,next]=ray.intersectObjects(decks.scene.children.filter((m: THREE.Object3D)=>m.visible));
    assert.ok(first.object===pot || first.object===tea);
    assert.ok(next.distance-first.distance>1e-5);
  }
  for(const {position:[s,p]} of [required(ACTIONS.find(o=>o.id==='serve'), 'ship action'),required(DESTINATIONS.find(o=>o.id==='09'), 'destination')])
    assert.ok(Math.hypot(s-teaTarget.at[0],p-teaTarget.at[1])<teaTarget.reach);
});
