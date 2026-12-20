import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.js';
import {BOTTLE_PROFILE, SHIP_DIMS, recipeToShip} from '../shared/lakeside-ship.js';
import {createDecks,hullHalfWidth} from '../public/space/ship/decks.js';
import {sweepRig} from '../scripts/ship-rig-check.mjs';
import {createShipStudy} from '../public/space/ship/study.js';

function hits(scene, eye, direction) {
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
  assert.equal(stop.object.material.transparent,false);
  assert.ok(scene.children.every(m=>m.isMesh && m.material.depthTest && !!m.geometry.attributes.light && !!m.geometry.attributes.spill));
  assert.equal(scene.getObjectByName('ship-glass').material.depthWrite,false);
  study.dispose();
});

test('waves change only with displayed motion and stay within the bottle, including the shoulder', () => {
  const study=createShipStudy(THREE,hullHalfWidth);
  const {position}=study.scene.getObjectByName('ship-water').geometry.attributes;
  const rings=BOTTLE_PROFILE.map(([r,x])=>recipeToShip([x,r,0]));
  study.update({motionSeconds:3});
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
  function track(resource) {
    if(!resource || owned.has(resource)) return;
    owned.add(resource);
    resource.addEventListener('dispose',()=>owned.delete(resource));
  }
  for(const m of study.scene.children) {
    track(m.geometry); track(m.material); track(m.material.map);
    for(const attr of Object.values(m.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  }
  study.fallBack();
  assert.equal(study.lit,false);
  for(const m of study.scene.children) track(m.material);
  study.update({motionSeconds:99});
  assert.equal(study.scene.getObjectByName('ship-glass').material.transparent,true);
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
  const {SIGHTS,sightAngle}=await import('../public/space/ship/landmarks.js');
  const {ACTIONS}=await import('../shared/ship-plan.js');
  const {shipEye}=await import('../shared/ship-walk.js');
  const study=createShipStudy(THREE,hullHalfWidth),decks=createDecks(THREE);
  t.after(()=>{study.dispose();decks.dispose();});
  const eye=shipEye(ACTIONS.find(a=>a.id==='descend'));
  const camera=new THREE.PerspectiveCamera(68,1,.04,120);
  const ray=(at,name)=>{
    const {yaw,pitch}=sightAngle(at,name);
    camera.position.set(...toThree(at));
    camera.rotation.set(pitch,-yaw,0,'YXZ');
    camera.updateMatrixWorld();
    const r=new THREE.Raycaster();
    r.setFromCamera({x:0,y:0},camera);
    const target=new THREE.Vector3(...toThree(SIGHTS[name]));
    assert.ok(r.ray.distanceToPoint(target)<1e-5);
    return r.intersectObjects([study.scene,decks.scene],true).find(hit=>!hit.object.material.transparent);
  };
  decks.scene.updateMatrixWorld();
  for(const trim of [.28,.62,.72]) {
    study.update({actions:{trim},motionSeconds:1234});
    study.scene.updateMatrixWorld();
    for(const name of ['globe','eye','wave']) assert.equal(ray(eye,name)?.object.name,undefined,name+' '+trim);
    assert.equal(ray([16.35,0,eye[2]],'globe')?.object.name,'ship-wood');
  }
});
