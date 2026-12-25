import {required} from '../shared/guards.ts';
import {meshOf} from './mesh.ts';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {STUDY_INTEGRITY,loadStudy} from '../public/space/ship/study-archive.ts';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.ts';
import {cabinEyeToShip, BOTTLE_PROFILE, SHIP_DIMS, recipeToShip} from '../shared/lakeside-ship.ts';
import {createDecks,hullHalfWidth} from '../public/space/ship/decks.ts';
import {shipDrawRanges} from '../public/space/ship/draw-ranges.ts';
import {sweepRig} from '../scripts/ship-rig-check.ts';
import {buildShipStudy,createShipStudy} from '../public/space/ship/study.ts';

function hits(scene: THREE.Object3D, eye: readonly number[], direction: readonly number[]) {
  const ray=new THREE.Raycaster(new THREE.Vector3(...toThree(eye)),new THREE.Vector3(...toThree(direction)).normalize());
  return ray.intersectObjects(scene.children);
}

test('ship study occludes the mapped room at the mast, deck and cork but leaves the rail sightline clear', () => {
  const study=createShipStudy(THREE,hullHalfWidth), {scene}=study;
  study.update({motionSeconds:17});
  scene.updateMatrixWorld();
  const railEye=[18,-3.1,1.6];
  assert.equal(hits(scene, railEye, [0,-1,0])[0].object.name,'ship-glass');
  const decks=createDecks(THREE);
  decks.scene.updateMatrixWorld();
  assert.equal(hits(decks.scene, railEye, [0,0,-1])[0].object.userData.shipSurface,'weather');
  decks.dispose();
  assert.equal(hits(scene, [11,0,1.2], [1,0,0])[0].object.name,'ship-wood');
  const stop=hits(scene, [34,0,1.6], [SHIP_DIMS.cork-34,.3,SHIP_DIMS.axis-1.5])[0];
  assert.ok(Math.abs(stop.point.x-SHIP_DIMS.cork)<1e-4);
  assert.equal(meshOf(stop.object).material.transparent,false);
  assert.ok(scene.children.map(meshOf).every(m=>m.isMesh && m.material.depthTest && !!m.geometry.attributes.light && !!m.geometry.attributes.spill));
  assert.equal(meshOf(scene.getObjectByName('ship-glass')).material.depthWrite,false);
  study.dispose();
});

test('waves change only with displayed motion and stay within the bottle, including the shoulder', () => {
  const study=createShipStudy(THREE,hullHalfWidth);
  const {position}=meshOf(study.scene.getObjectByName('ship-water')).geometry.attributes;
  const rings=BOTTLE_PROFILE.map(([r,x])=>recipeToShip([x,r,0]));
  study.update({motionSeconds:3});
  assert.ok(position instanceof THREE.BufferAttribute);
  const first=position.array.slice(),version=position.version;
  study.update({motionSeconds:3,tier:'plain',calendar:{light:0}});
  assert.equal(position.version,version);
  for(const motionSeconds of [5,23,43,86]) {
    study.update({motionSeconds});
    assert.notDeepEqual(position.array,first);
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i);
      const j=rings.findIndex(([s],k)=>k>0 && rings[k-1][0]<=x && s>=x);
      assert.ok(j>0);
      const [a,p]=rings[j-1], [b,q]=rings[j];
      const r=p+(q-p)*(x-a)/(b-a);
      assert.ok(Math.hypot(position.getZ(i),position.getY(i)-SHIP_DIMS.axis)<=r+1e-4);
    }
  }
  study.update({motionSeconds:3});
  assert.deepEqual(position.array,first);
  study.dispose();
});

test('study survives a flat light fallback and releases its private geometry, maps and both material sets', () => {
  const study=createShipStudy(THREE,hullHalfWidth);
  const owned=new Set();
  function track(resource: THREE.Material | THREE.Texture | THREE.BufferGeometry | null) {
    if(!resource || owned.has(resource)) return;
    owned.add(resource);
    resource.addEventListener('dispose',()=>owned.delete(resource));
  }
  for(const m of study.scene.children.map(meshOf)) {
    track(m.geometry); track(m.material); track(m.material.map ?? null);
    for(const attr of Object.values(m.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  }
  study.fallBack();
  assert.equal(study.lit,false);
  for(const m of study.scene.children.map(meshOf)) track(m.material);
  study.update({motionSeconds:99});
  assert.equal(meshOf(study.scene.getObjectByName('ship-glass')).material.transparent,true);
  study.dispose();
  assert.equal(study.scene.children.length,0);
  assert.equal(owned.size,0);
});

test('the trimmed rig clears both walking volumes and fits the curved bottle', () => {
  const sweep=sweepRig();
  assert.equal(sweep.length,45);
  for(const {weather,lookout,lookoutGap,shell} of sweep) {
    assert.ok(weather>=2.1 && lookout>=2.1);
    assert.ok(lookoutGap>0 && shell>0);
  }
});

test('all three lookout marks clear the built rig on arrival, with real mast occlusion farther to port',async t=>{
  const {SIGHTS,sightAngle}=await import('../public/space/ship/landmarks.ts');
  const {ACTIONS}=await import('../shared/ship-plan.ts');
  const {shipEye}=await import('../shared/ship-walk.ts');
  const study=createShipStudy(THREE,hullHalfWidth),decks=createDecks(THREE);
  t.after(()=>{study.dispose();decks.dispose();});
  const eye=shipEye(required(ACTIONS.find(a=>a.id==='descend'), 'ACTIONS entry'));
  const camera=new THREE.PerspectiveCamera(68,1,.04,120);
  const ray=(at: readonly number[],name: string)=>{
    const {yaw,pitch}=sightAngle(at,name);
    camera.position.set(...toThree(at));
    camera.rotation.set(pitch,-yaw,0,'YXZ');
    camera.updateMatrixWorld();
    const r=new THREE.Raycaster();
    r.setFromCamera({x:0,y:0} as import('three').Vector2,camera);
    const target=new THREE.Vector3(...toThree(SIGHTS[name]));
    assert.ok(r.ray.distanceToPoint(target)<1e-5);
    return r.intersectObjects([study.scene,decks.scene],true).find(hit=>!meshOf(hit.object).material.transparent);
  };
  decks.scene.updateMatrixWorld();
  for(const trim of [.28,.62,.72]) {
    study.update({actions:{trim},motionSeconds:1234});
    study.scene.updateMatrixWorld();
    for(const name of ['globe','eye','wave']) assert.equal(ray(eye,name)?.object.name,undefined,name+' '+trim);
    assert.equal(ray([16.35,.4,eye[2]],'globe')?.object.name,'ship-wood');
  }
});

test('the reef clears the quilt from the ladder and platform, and the sill frames the real globe',async t=>{
  const {SIGHTS}=await import('../public/space/ship/landmarks.ts');
  const {ACTIONS,DESTINATIONS}=await import('../shared/ship-plan.ts');
  const {shipEye}=await import('../shared/ship-walk.ts');
  const {LAKESIDE_INTERIOR:room}=await import('../shared/lakeside-interior.ts');
  const study=createShipStudy(THREE,hullHalfWidth), decks=createDecks(THREE);
  t.after(()=>{study.dispose();decks.dispose();});
  const [a,d]=required(room.furniture.find(e=>e.id==='daybed')?.at, 'daybed location');
  const hem=cabinEyeToShip([a+.65,d-.15,room.floorRise+.47]);
  const visible=(pose: import('../shared/ship-walk.ts').ShipPose,target: readonly number[])=>{
    const at=shipEye(pose), delta=target.map((v,i)=>v-at[i]);
    const camera=new THREE.PerspectiveCamera(75,390/844,.04,500);
    camera.position.set(...toThree(at));
    camera.rotation.set(pose.pitch,-pose.yaw,0,'YXZ');
    camera.updateMatrixWorld();
    const p=new THREE.Vector3(...toThree(target)).project(camera);
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<1,'outside the phone crop');
    return ![decks.scene,study.scene].some(scene=>hits(scene,at,delta).some(h=>!meshOf(h.object).material.transparent));
  };
  decks.update({actions:{shutters:[1,1,1,1,1]}});
  decks.scene.updateMatrixWorld();
  for(const trim of [.28,.62,.72]){
    study.update({actions:{trim},motionSeconds:1234});
    study.scene.updateMatrixWorld();
    for(const pose of [DESTINATIONS[3],ACTIONS.find(a=>a.id==='descend')]) assert.ok(visible(required(pose, 'pose'),hem));
  }
  const doorway={surface:'living',position:[5.5,0],yaw:-Math.PI/2,pitch:-.11};
  assert.ok(visible(doorway,SIGHTS.globe));
  decks.update({actions:{shutters:[0,0,0,0,0]}});
  decks.scene.updateMatrixWorld();
  assert.ok(!visible(doorway,SIGHTS.globe));
});

test('the immutable study archive reproduces the recipes at rest and under sail',async t=>{
  const bytes=await readFile(new URL('../public/assets/lakeside-ship-v1/study.bin',import.meta.url));
  assert.equal(STUDY_INTEGRITY,'sha256-'+createHash('sha256').update(bytes).digest('base64'));
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(bytes));
  const {buffers}=required(await loadStudy(), 'study');
  assert.equal(required(fetch.mock.calls[0].arguments[1], 'fetch.mock.calls[0].arguments[1]').integrity,STUDY_INTEGRITY);
  const before=buffers.slice(0);
  const reference=createShipStudy(THREE,hullHalfWidth);
  const ship=createShipStudy(THREE,hullHalfWidth,{buffers});
  t.after(()=>{ship.dispose();reference.dispose();});
  for(const frame of [null,{motionSeconds:13,actions:{trim:.67,anchor:.83,helm:-.4}}]) {
    if(frame) { reference.update(frame); ship.update(frame); }
    assert.equal(reference.scene.children.length,ship.scene.children.length);
    for(const {name,geometry} of reference.scene.children.map(meshOf)) {
      const next=meshOf(ship.scene.getObjectByName(name)).geometry;
      assert.ok(next.index && geometry.index, name);
      assert.deepEqual(next.index.array,geometry.index.array,name);
      for(const [key,attr] of Object.entries(geometry.attributes)) {
        const a=attr.array,b=next.attributes[key].array;
        assert.equal(a.length,b.length);
        // Allow the last bits of trigonometric functions to vary by platform.
        assert.ok(a.every((value,i)=>Math.abs(value-b[i])<1e-5),name+' '+key);
      }
    }
  }
  const ranges=shipDrawRanges(THREE,ship.scene);
  ranges(new THREE.PerspectiveCamera(),false);
  assert.deepEqual(buffers,before);
  // A cancelled boarding disposes partial work and leaves the template
  // available, including the indices that were culled on a previous visit.
  let disposed=false,seen=false;
  class Visit extends THREE.Scene {
    add(mesh: THREE.Object3D) {
      seen=true;
      meshOf(mesh).material.addEventListener('dispose',()=>{disposed=true;});
      return super.add(mesh);
    }
  }
  const steps=buildShipStudy({...THREE,Scene:Visit},hullHalfWidth,{buffers});
  for(const _batch of steps) if(seen) break;
  assert.ok(seen, 'observed a partial build');
  assert.ok(disposed);
  assert.deepEqual(buffers,before);
  fetch.mock.mockImplementation(async()=>new Response(null,{status:404}));
  assert.equal(await loadStudy(),null);
  fetch.mock.mockImplementation(async()=>new Response(bytes.subarray(0,128)));
  assert.equal(await loadStudy(),null);
});
