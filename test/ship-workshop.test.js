import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.js';
import {createDecks} from '../public/space/ship/decks.js';
import {starView,workshopView} from '../public/space/ship/workshop.js';
import {OBSTACLES} from '../shared/ship-plan.js';

const vector=p=>new THREE.Vector3(...toThree(p));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' != '+b);
function workshop(t) {
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const part=id=>decks.scene.children.find(m=>m.userData.shipPart===id);
  const model=id=>part('workshop-'+id);
  const bounds=id=>new THREE.Box3().setFromObject(model(id),true);
  const show=actions=>{
    decks.update({actions});
    decks.scene.updateMatrixWorld();
  };
  const ray=(eye,target)=>{
    const origin=vector(eye),dir=target.clone().sub(origin).normalize();
    const [hit,next]=new THREE.Raycaster(origin,dir).intersectObjects(decks.scene.children.filter(m=>m.visible));
    assert.ok(hit && (!next||next.distance-hit.distance>1e-5),'competing surfaces');
    return hit;
  };
  return {part,model,bounds,show,ray};
}

test('the model pays out one crossed cord and takes up the other independently of the real tiller',t=>{
  const {part,model,bounds,show,ray}=workshop(t);
  const hub=vector([6.35,-2.299,-3.644]),stock=vector([5.55,-2.545,-3.82]);
  show({helm:.5});
  const tiller=part('tillerSlide').matrixWorld.clone();
  for(const modelHelm of [-1,-.5,0,.5,1]) {
    show({helm:.5,modelHelm,cover:1});
    assert.ok(tiller.equals(part('tillerSlide').matrixWorld));
    const rudder=model('rudder'), wheel=model('wheel');
    near(rudder.localToWorld(stock.clone()).distanceTo(stock),0);
    near(wheel.localToWorld(hub.clone()).distanceTo(hub),0);
    near(rudder.rotation.y,modelHelm*Math.PI/6);
    const arc=.093*rudder.rotation.y;
    near(wheel.rotation.z*.026,arc);
    for(const name of ['line0','line1']) {
      const line=model(name);
      near(line.position.length(),Math.abs(arc));
      assert.ok((name==='line0'?1:-1)*line.position.x*arc<=0);
      const point=bounds(name).getCenter(new THREE.Vector3());
      assert.equal(ray(workshopView,point).object,line);
    }
  }
  const rolled=model('wheel').matrixWorld.clone();
  show({modelHelm:1,helm:-1});
  assert.ok(!tiller.equals(part('tillerSlide').matrixWorld));
  assert.ok(rolled.equals(model('wheel').matrixWorld));
});

test('the removable board and star lid clear the gearing and expose an empty pair of chocks',t=>{
  const {bounds,model,show,ray}=workshop(t);
  const bench=OBSTACLES.find(o=>o.id==='workbench');
  show({});
  for(const name of ['line0','line1'])
    assert.equal(ray(workshopView,bounds(name).getCenter(new THREE.Vector3())).object,model('cover'));
  const centre=vector([6.807,-2.457,-3.906]);
  assert.equal(ray(starView,centre).object,model('star'));
  for(let i=0;i<=20;i++) {
    show({modelHelm:i/10-1,cover:i/20,star:i/20});
    for(const id of ['star','cover']) {
      const box=bounds(id);
      assert.ok(box.min.x>=bench.s0 && box.max.x<=bench.s1);
      assert.ok(-box.max.z>=bench.p0 && -box.min.z<=bench.p1);
      for(const other of ['wheel','rudder','line0','line1']) assert.ok(!box.intersectsBox(bounds(other)),other);
    }
  }
  near(ray(starView,centre).point.y,centre.y);
  for(const side of [-1,1]) {
    const x=centre.x+.093*side;
    const seat=ray(starView,vector([x,-2.457,-3.902]));
    near(seat.point.y,-3.902);
    const rim=ray(starView,vector([x,-2.399,-3.865]));
    assert.ok(rim.point.y>seat.point.y+.03);
  }
});
