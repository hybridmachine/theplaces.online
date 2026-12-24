import {meshOf} from './mesh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {shipRig,TRIM} from '../shared/ship-rig.ts';
import {BOTTLE_PROFILE,SHIP_DIMS,recipeToShip} from '../shared/lakeside-ship.ts';
import {DECKS,HEADROOM,halfWidth,deckHeight} from '../shared/ship-plan.ts';
import {createShipStudy} from '../public/space/ship/study.ts';
import {hullHalfWidth} from '../public/space/ship/decks.ts';
import {toThree} from '../public/space/geometry.ts';

const distance=(a: readonly number[],b: readonly number[])=>Math.hypot(...a.map((v,i)=>v-b[i]));
const marks=[TRIM.min,TRIM.centre,TRIM.max];
const profile=BOTTLE_PROFILE.map(([r,x])=>recipeToShip([x,r,0]));
function clear([s,p,h]: readonly number[],r: number=.033) {
  const i=profile.findIndex(([x],i)=>i>=3 && x>=s);
  const [x,a]=profile[i-1],[y,b]=profile[i];
  assert.ok(Math.hypot(p,h-SHIP_DIMS.axis)+r<a+(b-a)*(s-x)/(y-x),'glass');
  for(const id of ['weather','lookout']){
    const deck=DECKS[id],floor=deckHeight(id,s);
    if(s<deck.s0-r || s>deck.s1+r || Math.abs(p)>halfWidth(id,s)+r || h+r<floor) continue;
    assert.ok(h-r>floor+HEADROOM,id+' '+[s,p,h]);
  }
}

test('slack and gusting canvas stays attached to the yards and clews and inside the glass',()=>{
  for(const trim of marks) {
    const calm=shipRig(trim,0,{strength:0,crest:0});
    const full=shipRig(trim,.21,{strength:1,crest:Math.PI/2});
    const yards=full.lines.filter(l=>l.turning && l.finish==='wood');
    assert.equal(yards.length,8);
    assert.equal(full.sails.length,11);
    assert.equal(full.pennants.length,3);
    for(const [i,yard] of yards.entries()) {
      const windy=full.sails[i], still=calm.sails[i];
      assert.ok(distance(windy(.5,.5),still(.5,.5))>.7);
      for(const u of [0,.25,.5,.75,1]){
        const head=windy(u,0);
        assert.ok(Math.abs(distance(yard.a,head)+distance(head,yard.b)-distance(yard.a,yard.b))<1e-6);
        assert.deepEqual(head,still(u,0));
      }
      for(const u of [0,1]) assert.ok(distance(windy(u,1),still(u,1))<1e-6);
    }
    for(const rig of [calm,full]){
      for(const f of [...rig.sails,...rig.pennants]) for(let j=0;j<=24;j++)
        for(let k=0;k<=12;k++) clear(f(j/24,k/12));
      for(const {a,b,r} of rig.lines) for(let i=0;i<=16;i++)
        clear(a.map((v,j)=>v+(b[j]-v)*i/16),r);
    }
  }
});

test('the two braces keep their paid-out length, turn through blocks and lead to marked pins clear of home',()=>{
  for(let i=0;i<=44;i++){
    const rig=shipRig(TRIM.min+i*.01,i);
    const yard=rig.lines.filter(l=>l.turning && l.finish==='wood')[3];
    for(const [j,{pin,block,path,length,marks}] of rig.braces.entries()) {
      assert.deepEqual(path[0],j?yard.b:yard.a);
      assert.deepEqual(path.at(-1),block);
      for(let k=1;k<path.length;k++){
        clear(path[k]);
        assert.ok(Math.abs(distance(path[k-1],path[k])-length/(path.length-1))<1e-6);
      }
      for(const p of [pin,...marks.flat(),block]) {
        assert.ok(Math.abs(p[1])>halfWidth('weather',p[0]));
        assert.ok(Math.abs(p[0]-17.8)>2);
        assert.ok(Math.abs(distance(block,p)+distance(p,pin)-distance(block,pin))<1e-6);
      }
    }
  }
});

test('the drawn rig and pick meshes follow trim, freeze under reduced motion and survive flat fallback',t=>{
  const study=createShipStudy(THREE,hullHalfWidth);
  t.after(()=>study.dispose());
  const scene=study.scene,linen=meshOf(scene.getObjectByName('ship-linen')).geometry.attributes.position;
  const actions={trim:TRIM.min};
  study.update({actions,motionSeconds:6});
  const eased=linen.array.slice();
  study.update({actions,motionSeconds:9});
  assert.notDeepEqual(linen.array,eased);
  study.update({actions,motionSeconds:6});
  assert.deepEqual(linen.array,eased);
  assert.ok(linen instanceof THREE.BufferAttribute);
  const version=linen.version;
  study.update({actions,motionSeconds:6});
  assert.equal(linen.version,version);
  study.fallBack();
  for(const trim of marks) {
    study.update({reducedMotion:true,actions:{trim},motionSeconds:3});
    const rest: THREE.TypedArray=linen.array.slice();
    study.update({reducedMotion:true,actions:{trim},motionSeconds:19});
    assert.deepEqual(linen.array,rest);
    const rig=shipRig(trim);
    for(let j=0;j<11;j++) for(const [u,v] of [[0,0],[12,6],[24,12]]){
      const idx=j*25*13+v*25+u;
      const sample=[linen.getX(idx),linen.getY(idx),linen.getZ(idx)];
      assert.ok(distance(sample,toThree(rig.sails[j](u/24,v/12)))<1e-5);
    }
    const ray=new THREE.Raycaster(new THREE.Vector3(...toThree([20.27,-3.35,1.565])),new THREE.Vector3(0,0,1));
    const [first,second]=ray.intersectObjects(scene.children);
    assert.equal(first.object.name,'ship-paint');
    assert.ok(first.distance>1 && first.distance<1.11 && second.distance-first.distance>1e-5);
  }
});
