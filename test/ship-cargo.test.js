import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {OBSTACLES} from '../shared/ship-plan.js';
import {toThree} from '../public/space/geometry.js';
import {createDecks} from '../public/space/ship/decks.js';
import {cargoView,cargoPortrait,crateViews} from '../public/space/ship/cargo.js';

const point=p=>new THREE.Vector3(...toThree(p));
const near=(a,b)=>Math.abs(a-b)<1e-5;
function cargo(t) {
  const decks=createDecks(THREE), pieces=decks.scene.children;
  const part=id=>pieces.find(m=>m.userData.shipPart==='cargo-'+id);
  const masks=part('screen').material.map;
  let disposals=0;
  masks.addEventListener('dispose',()=>disposals++);
  t.after(()=>{
    decks.dispose();
    assert.equal(disposals,1);
  });
  function show(crates,stencil=0) {
    decks.update({actions:{crates,stencil}});
    decks.scene.updateMatrixWorld();
  }
  function aim(from,to) {
    const ray=new THREE.Raycaster(point(from),point(to).sub(point(from)).normalize());
    const hits=ray.intersectObjects(pieces.filter(o=>o.visible));
    assert.ok(hits.length>0);
    if(hits.length>1) assert.ok(hits[1].distance-hits[0].distance>1e-5,'two exposed surfaces at the same depth');
    return hits;
  }
  return {decks,part,masks,show,aim};
}

test('the hood selects the matching die on folded cloth and flat fallback keeps all three marks',t=>{
  const {decks,part,masks,show,aim}=cargo(t);
  const screen=part('screen'),uv=screen.geometry.attributes.uv,original=uv.array.slice();
  const {data,width,height}=masks.image;
  const silhouettes=new Set();
  for(let i=0;i<3;i++) {
    const shape=[];
    for(let y=0;y<height;y+=4) for(let x=0;x<width/3;x+=4)
      shape.push(data[(width*y+i*width/3+x)*4]<60?1:0);
    assert.ok(shape.includes(1) && shape.includes(0),'a shadow inside a lit patch');
    silhouettes.add(shape.join(''));
  }
  assert.equal(silhouettes.size,3);
  for(const eye of [cargoView,cargoPortrait]) {
    if(eye===cargoPortrait) decks.fallBack();
    for(const i of [2,1,0]) {
      show([1,1,1],i);
      const [cloth]=aim(eye,[15.55,3.305,-3.077]);
      assert.equal(cloth.object,screen);
      const [label]=aim(eye,[crateViews[i][0],2.085,-4.23]);
      for(const hit of [label,cloth]) {
        assert.equal(hit.object.material.map,masks);
        assert.equal(Math.floor(hit.uv.x*3),i);
      }
      assert.ok(near(part('hood').position.y,(i-1)*.059));
      const version=uv.version;
      show([0,0,0],i);
      assert.equal(uv.version,version);
    }
    assert.deepEqual(uv.array,original);
  }
});

test('each lid pivots inside its crate bay, clear of the aisle and suspended lantern',t=>{
  const {part,show}=cargo(t);
  const chest=OBSTACLES.find(o=>o.id==='sea-chest');
  for(let j=0;j<=24;j++) {
    show([j/24,(24-j)/24,j/24]);
    let edge=chest.s0;
    for(const [i,[s]] of crateViews.entries()) {
      const lid=part('lid-'+i),hinge=point([s,2.688,-4.018]);
      assert.ok(lid.localToWorld(hinge.clone()).distanceTo(hinge)<1e-5);
      if(lid.rotation.x===0) {
        const p=lid.geometry.attributes.position;
        for(let k=0;k<p.count;k++) if(p.getY(k)<hinge.y-.001)
          assert.ok(Math.abs(p.getX(k)-s)<.273 && -p.getZ(k)>2.151 && -p.getZ(k)<2.65,
            'lid battens drop into the opening without touching a side');
      }
      const {min,max}=new THREE.Box3().setFromObject(lid,true);
      assert.ok(min.x>edge && max.x<chest.s1 && min.z>-chest.p1 && max.z< -chest.p0);
      assert.ok(max.y< -3.314 && min.y> -4.04);
      edge=max.x;
    }
  }
});

test('each lower cask shows its bung and the two fish chocks clear of the aisle',t=>{
  const {aim,show}=cargo(t);
  show([0,0,0]);
  const casks=OBSTACLES.find(o=>o.id==='barrels');
  for(const s of [21.03,21.85,22.67]) {
    const eye=[s+.018,-1.355,-4.22];
    const [bung]=aim(eye,[s,-2.229,-4.355]);
    assert.ok(near(bung.point.z,2.223));
    for(const side of [-1,1]) {
      const [carving,wood]=aim(eye,[s+side*.195,-2.145,-4.858]);
      assert.ok(-carving.point.z<casks.p1 && near(wood.point.z,2.152));
      assert.ok(carving.object.geometry.attributes.color.getX(carving.face.a)<.04);
    }
  }
});

test('any combination uncovers the corresponding instrument and one finite ship with a lit stern',t=>{
  const {part,decks,show,aim}=cargo(t);
  const targets=[[14.893,2.582,-4.078],[15.55,2.402,-4.137],[16.053,2.395,-4.157]];
  const glass=part('glass'),model=part('model');
  assert.equal(decks.scene.children.filter(m=>m.userData.shipPart==='cargo-model').length,1);
  assert.ok(model.geometry.index.count/3<1000);
  for(const flat of [false,true]) {
    if(flat) decks.fallBack();
    assert.ok(glass.material.transparent && glass.material.opacity<.5);
    for(let state=0;state<8;state++) {
      const crates=crateViews.map((_,i)=>(state>>i)&1);
      show(crates);
      assert.equal(model.visible,!!crates[2]);
      assert.equal(glass.visible,model.visible);
      for(const [i,eye] of crateViews.entries()) {
        const [first,second]=aim(eye,targets[i]);
        if(!crates[i]) assert.equal(first.object,part('lid-'+i));
        else if(i===2) {
          assert.equal(first.object,glass);
          assert.equal(second.object,model);
          assert.ok(model.geometry.attributes.color.getX(second.face.a)>8,'stern lamp');
        } else {
          assert.equal(first.object.userData.shipPart,'detail');
          const color=first.object.geometry.attributes.color;
          assert.ok(i?color.getZ(first.face.a)>.4:color.getX(first.face.a)>1);
        }
      }
    }
  }
});
