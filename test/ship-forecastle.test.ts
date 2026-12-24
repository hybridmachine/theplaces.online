import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createDecks,hullHalfWidth} from '../public/space/ship/decks.ts';
import {sea} from '../public/space/ship/ocean.ts';
import {OBSTACLES,travelAt} from '../shared/ship-plan.ts';
import {toThree} from '../public/space/geometry.ts';

function build(t: import('node:test').TestContext) {
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  decks.scene.updateMatrixWorld();
  return decks;
}

test('the windlass pays the same five metres through the hawse in both directions',t=>{
  const decks=build(t);
  const part=(id: string)=>meshOf(decks.scene.children.find((m: THREE.Object3D)=>m.userData.shipPart===id));
  const chain=part('bowChain'), drum=part('bowDrum'), anchor=part('bowAnchor'), feed=part('bowFeed');
  const obstacle=required(OBSTACLES.find(o=>o.id==='anchor'), 'obstacle');
  const {position}=part('bowFish').geometry.attributes;
  function shoal() {
    let sum=0;
    for(let i=0;i<position.count;i++) {
      const s=position.getX(i),p=-position.getZ(i);
      assert.ok(p>hullHalfWidth(s,position.getY(i)) && position.getY(i)<-4.5);
      sum+=Math.hypot(s-34.65,p-3.7);
    }
    return sum/position.count;
  }
  const home=shoal();
  for(const fraction of [0,.043,.25,.7,1,.83,.17,0]){
    decks.update({actions:{anchor:fraction},motionSeconds:0});
    decks.scene.updateMatrixWorld();
    const travel=fraction*5;
    assert.ok(Math.abs(drum.rotation.z*.226-travel)<1e-5);
    assert.ok(Math.abs(chain.position.y+travel)<1e-5);
    assert.equal(anchor.position.y,chain.position.y);
    const g=chain.geometry, end=g.attributes.position;
    let top=-Infinity;
    for(let i=0;i<g.drawRange.count;i++) top=Math.max(top,end.getY(required(g.index, 'g.index').getX(i))+chain.position.y);
    assert.ok(top>.05 && top<.23,'top link remains inside the hawse');
    const a=required(travelAt(obstacle,fraction), 'a'), box=new THREE.Box3().setFromObject(anchor);
    assert.ok(box.min.x>=a.s0 && box.max.x<=a.s1 && -box.max.z>=a.p0 && -box.min.z<=a.p1);
    assert.ok(box.min.y>=a.h && box.max.y<=a.h+a.height);
    const mark=feed.geometry.attributes.color;
    assert.equal(mark.getX(Math.floor(mark.count/2))>.9,fraction===1);
    if(fraction===1) assert.ok(shoal()>home+1,'fish scatter clear of the flukes');
    if(fraction===0) assert.equal(shoal(),home);
  }
});

test('the rudder curls only the stern current and the anchor disturbs the water at the bow',t=>{
  const waves=sea(THREE,hullHalfWidth);
  t.after(()=>waves.geometry.dispose());
  const {position:p,color}=waves.geometry.attributes;
  const sample=(helm: number,anchor: number)=>{
    waves.update({motionSeconds:8,actions:{helm,anchor}});
    return p.array.slice();
  };
  const port=sample(-1,0), starboard=sample(1,0), down=sample(1,1);
  let moment=0, ripple=0;
  for(let i=0;i<p.count;i++){
    const s=p.getX(i),q=-p.getZ(i),j=i*3+1;
    if(s>=0) assert.equal(port[j],starboard[j]);
    if(s<0) moment+=q*(port[j]-starboard[j]);
    if(Math.hypot(s-34.65,q-3.7)>3.3) assert.equal(starboard[j],down[j]);
    else ripple+=down[j]-starboard[j];
    assert.ok(color.getW(i)>0 && color.getW(i)<=1);
  }
  assert.ok(moment>1 && ripple>0);
  assert.deepEqual(sample(-1,0),port);
});

test('windlass and netted stop have unambiguous exposed faces and leave the approach clear',t=>{
  const decks=build(t);
  const v=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
  for(const [origin,dir,distance] of [
    [[33.4,.56,1.041],[1,0,0],1.05],
    [[42.2,.019,1.337],[1,0,0],.71],
    ...[-1,1].flatMap(sign=>[40.45,41.96].map(x=>[[x,0,1.35],[0,sign,0],.73] as const))
  ] as const){
    const [front,second]=new THREE.Raycaster(v(origin),v(dir)).intersectObjects(decks.scene.children,false);
    assert.ok(front && front.distance>=distance-.03 && front.distance<=distance+.06);
    assert.ok(!second || second.distance-front.distance>1e-5);
  }
  for(const s of [38.6,39.62,41.38,42.2]) for(const p of [-.45,0,.45]){
    const hit=new THREE.Raycaster(v([s,p,2.45]),v([0,0,-1])).intersectObjects(decks.scene.children,false)[0];
    assert.equal(hit?.object.userData.shipSurface,'weather');
  }
});
