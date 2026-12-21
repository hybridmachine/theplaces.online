import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createDecks} from '../public/space/ship/decks.js';
import {toThree} from '../public/space/geometry.js';

const point=p=>new THREE.Vector3(...toThree(p));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' != '+b);

function mechanism(t){
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const parts=decks.scene.children;
  return {
    steer(helm){
      decks.update({actions:{helm}});
      decks.scene.updateMatrixWorld();
    },
    part:id=>parts.find(m=>m.userData.shipPart===id),
    ray(from,to){
      const origin=point(from), dir=point(to).sub(origin).normalize();
      return new THREE.Raycaster(origin,dir).intersectObjects(parts);
    }
  };
}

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
