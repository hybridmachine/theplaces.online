import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.js';
import {createDecks} from '../public/space/ship/decks.js';
import {messTarget,messView} from '../public/space/ship/mess.js';
import {OBSTACLES} from '../shared/ship-plan.js';
import {BEAT,TUNE} from '../shared/ship-living.js';

function fixture(t) {
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const room=decks.scene.children.filter(m=>m.userData.shipRoom==='08');
  const part=name=>room.find(m=>m.userData.shipPart==='mess-'+name);
  const bounds=name=>new THREE.Box3().setFromObject(part(name),true);
  const show=(actions,reducedMotion=false)=>{
    decks.update({actions,reducedMotion});
    decks.scene.updateMatrixWorld();
  };
  function probe(at,dir) {
    const ray=new THREE.Raycaster(new THREE.Vector3(...toThree(at)),new THREE.Vector3(...toThree(dir)));
    const [hit,next]=ray.intersectObjects(room.filter(m=>m.visible));
    assert.ok(hit && (!next || next.distance-hit.distance>1e-5),'competing surfaces at '+at);
    return hit;
  }
  return {bounds,show,probe,part};
}

test('the eighth place clears the table through its arc and the drawer stays inside its envelope',t=>{
  const {bounds,show,probe,part}=fixture(t);
  const table=OBSTACLES.find(o=>o.id==='mess-table'), top=table.h+table.height;
  show({});
  const centre=bounds('cup').getCenter(new THREE.Vector3());
  const [x0,y0,z0]=messView;
  const dir=centre.sub(new THREE.Vector3(...toThree([x0,y0,z0]))).normalize();
  assert.equal(probe([x0,y0,z0],[dir.x,-dir.z,dir.y]).object,part('cup'),'apron hides the hook');
  for(let i=0;i<=20;i++) for(const open of [false,true]) {
    show(open?{leaf:1,drawer:i/20}:{leaf:i/20});
    const panel=bounds('leaf'),drawer=bounds('drawer'),cup=bounds('cup');
    for(const obj of [panel,drawer,cup,bounds('crank')]) {
      assert.ok(obj.min.x>=table.s0 && obj.max.x<=table.s1);
      assert.ok(-obj.max.z>=table.p0 && -obj.min.z<=table.p1);
    }
    assert.ok(!panel.intersectsBox(drawer) && !panel.intersectsBox(cup));
  }
  show({leaf:1});
  const [s,,h]=messTarget.at,x=s+.24,y=table.p0+.149;
  const down=[0,0,-1];
  const ring=probe([x+.069,y+.004,h+.4],down);
  assert.equal(ring.object,part('leaf'));
  assert.ok(ring.point.y>top);
  for(const brew of ['mint','orange']) {
    show({leaf:1,cup:true,filled:true,brew});
    assert.ok(Math.abs(bounds('cup').min.y-top)<1e-5);
    assert.equal(probe([x+.005,y+.012,h+.4],down).object,part(brew));
  }
  show({leaf:1,cup:true,filled:false});
  assert.equal(probe([x+.005,y+.012,h+.4],down).object,part('cup'));
});

test('the six music box holes pass the fingers in score order with or without motion',t=>{
  const {show,bounds,probe,part}=fixture(t);
  for(const reduced of [false,true]) for(const [i,n] of TUNE.entries()) {
    show({leaf:1,drawer:1,music:BEAT*(i+.53)},reduced);
    const strip=bounds('roll').getCenter(new THREE.Vector3());
    const fingers=bounds('fingers').getCenter(new THREE.Vector3());
    assert.ok(part('fingers').visible);
    const y=strip.y+.009*(n-4);
    // See the dark backing through a hole and paper immediately beside it.
    const read=x=>probe([x,1,y+.001],[0,1,0]).object;
    assert.equal(read(fingers.x),part('drawer'));
    assert.equal(read(fingers.x+.012),part('roll'));
  }
  show({leaf:1,drawer:1,music:-1});
  assert.equal(part('fingers').visible,false);
});
