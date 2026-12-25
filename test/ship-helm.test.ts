import {meshOf} from './mesh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createDecks,hullHalfWidth} from '../public/space/ship/decks.ts';
import {createShipStudy} from '../public/space/ship/study.ts';
import {DESTINATIONS,LONGBOAT,halfWidth} from '../shared/ship-plan.ts';
import {shipEye} from '../shared/ship-walk.ts';
import {toThree} from '../public/space/geometry.ts';

const point=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
const near=(a: number,b: number)=>assert.ok(Math.abs(a-b)<1e-5,a+' != '+b);

function mechanism(t: import('node:test').TestContext){
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const parts=decks.scene.children;
  return {
    steer(helm: number){
      decks.update({actions:{helm}});
      decks.scene.updateMatrixWorld();
    },
    part:(id: string)=>meshOf(parts.find((m: THREE.Object3D)=>m.userData.shipPart===id)),
    ray(from: readonly number[],to: readonly number[]){
      const origin=point(from), dir=point(to).sub(origin).normalize();
      return new THREE.Raycaster(origin,dir).intersectObjects(parts);
    }
  };
}

test('the helm sees the longboat past the mizzen and the port rail carries pins and bound hanks',t=>{
  const decks=createDecks(THREE),study=createShipStudy(THREE,hullHalfWidth);
  t.after(()=>{decks.dispose();study.dispose();});
  const parts=[...decks.scene.children,...study.scene.children];
  const fittings=meshOf(decks.scene.getObjectByName('ship/02/paint/'));
  function sight(pose: import('../shared/ship-walk.ts').ShipPose){
    const camera=new THREE.PerspectiveCamera(75,390/844,.04,120);
    camera.position.copy(point(shipEye(pose)));
    camera.rotation.set(pose.pitch,-pose.yaw,0,'YXZ');
    camera.updateMatrixWorld();
    decks.update({pose,camera});
    study.update();
    decks.scene.updateMatrixWorld();
    return (target: readonly number[])=>{
      const ray=new THREE.Raycaster(camera.position,point(target).sub(camera.position).normalize());
      const [hit,next]=ray.intersectObjects(parts.filter(m=>m.visible));
      assert.equal(hit.object.name,fittings.name,'blocked '+target);
      assert.ok(!next || next.distance-hit.distance>1e-5,'depth tie '+target);
      const {x,y}=hit.point.clone().project(camera);
      assert.ok(Math.max(Math.abs(x),Math.abs(y))<1,'outside portrait frame '+target);
      return hit.point;
    };
  }
  const helm=sight(DESTINATIONS[0]);
  for(const ds of [-1,1.3]){
    const hit=helm([LONGBOAT.s+ds,LONGBOAT.p+.33,.8]);
    assert.ok(Math.abs(hit.x-LONGBOAT.s)<1.825 && Math.abs(-hit.z-LONGBOAT.p)<.78);
  }
  // The former flat-topped chocks showed through the boat floor.
  for(const ds of [-.965,.965]) for(const dx of [-.063,.063]) {
    const from=point([LONGBOAT.s+ds+dx,LONGBOAT.p+.071,.6]);
    const ray=new THREE.Raycaster(from,new THREE.Vector3(0,-1,0));
    const [floor,chock]=ray.intersectObject(fittings);
    near(floor.point.y,.23);
    assert.ok(floor.point.y-chock.point.y>.05);
  }
  const port=sight({surface:'weather',position:[16,3.1],yaw:-.86,pitch:.16});
  for(const s of [13.05,13.45,13.85,14.25]){
    const p=halfWidth('weather',s);
    assert.ok(port([s,p+.21,1.434]).y>1.4);
    if(s===13.05 || s===13.85){
      const loop=port([s+.101,p+.03,1.11]);
      assert.ok(-loop.z-p<.055,'hank falls inboard of cap');
    }
  }
  const pos=fittings.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    const s=pos.getX(i),p=-pos.getZ(i);
    if(p>0) assert.ok(p>=halfWidth('weather',s),'pin rail intrudes on walking edge');
    else assert.ok(p<=-2.06,'boat narrows starboard passage');
  }
});

test('the steering wire pays out the arc wound on the barrel and the pin stays in the tiller slot',t=>{
  const {steer,part}=mechanism(t);
  const wheel=part('wheel'),rope=part('rope'),tiller=part('tiller'),slide=part('tillerSlide');
  for(const helm of [-1,-.5,0,.5,1,0]){
    steer(helm);
    const angle=helm*Math.PI*24/180;
    near(tiller.rotation.y,angle);
    near(part('pointer').rotation.x,angle*3);
    near(wheel.localToWorld(point([3.1,0,1.09])).distanceTo(point([3.1,0,1.09])),0);
    near(tiller.localToWorld(point([-.3,0,-4])).distanceTo(point([-.3,0,-4])),0);
    near(-slide.position.z,wheel.rotation.x*.172);
    near(rope.position.x,-wheel.rotation.x*.031/(2*Math.PI));
    const winding=new THREE.Box3().setFromObject(rope,true);
    assert.ok(winding.min.x>3.128 && winding.max.x<3.456,'rope between cheeks');
    const pin=tiller.worldToLocal(slide.localToWorld(point([2.65,0,-4.04])));
    near(pin.z,0);
    assert.ok(pin.x-.044>2.45 && pin.x+.044<3.066,'pin clear of slot ends');
    const blade=tiller.localToWorld(point([-1.25,0,-4]));
    near(blade.z,.95*Math.sin(angle));
  }
});

test('the brass spindle end stands clear of the bearing from both sides of the helm',t=>{
  const {steer,ray}=mechanism(t);
  for(const helm of [-1,0,1]) {
    steer(helm);
    for(const side of [-1,1]) for(const x of [3.74,4.48]) {
      const eye=[x,side*1.42,1.96];
      // The lower half of the disc used to share its plane with the block.
      // Stay off the triangle fan's spokes when measuring a second hit.
      for(const p of [-.067,-.013,.041,.078]) for(const h of [.998,1.045,1.078]) {
        const target=[3.54,p,h];
        const [cap,behind]=ray(eye,target);
        near(cap.point.distanceTo(point(target)),0);
        assert.ok(behind.distance-cap.distance>.001,'competing face at '+target);
      }
    }
  }
});

test('the pointer, fixed compass and red sliding block are visible at center and both stops',t=>{
  const {steer,part,ray}=mechanism(t);
  const eye=[2.16,0,1.96];
  for(const helm of [-1,0,1]){
    steer(helm);
    const a=helm*Math.PI*.4;
    const [needle,behind]=ray(eye,[3.006,-.068*Math.sin(a),1.09+.068*Math.cos(a)]);
    assert.equal(needle.object,part('pointer'));
    assert.ok(behind.distance-needle.distance>.005,'indicator clear of quadrant');
    const [compass]=ray(eye,[3.373,-.535,1.589]);
    assert.equal(compass.object.name,'ship/01/metal/detail');
    near(compass.point.y,1.589);
    const [block]=ray([4.05,0,-3.42],[2.65,-part('tillerSlide').position.z,-3.85]);
    assert.equal(block.object,part('tillerSlide'));
  }
});

test('the stern lean sees the gilded name without depth ties and the current beyond it',t=>{
  const {steer,ray}=mechanism(t);
  steer(0);
  const eye=[.17,0,1.95];
  for(const i of [-4,0,4]){
    const [letter,cap]=ray(eye,[.042,i*.099+.001,1.452]);
    near(letter.point.y,1.452);
    near(cap.point.y,1.45);
  }
  for(const side of [-1,1]) assert.equal(ray(eye,[-6,side*1.5,-4.14]).length,0);
});
