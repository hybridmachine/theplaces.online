import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {OBSTACLES} from '../shared/ship-plan.ts';
import {shipEye,shipRoute} from '../shared/ship-walk.ts';
import {toThree} from '../public/space/geometry.ts';
import {createShipActions} from '../public/space/ship/actions.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {cargoView,cargoPortrait,crateViews} from '../public/space/ship/cargo.ts';

const point=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
const near=(a: number,b: number)=>Math.abs(a-b)<1e-5;
function cargo(t: import('node:test').TestContext) {
  const decks=createDecks(THREE), pieces=decks.scene.children;
  const part=(id: string)=>meshOf(pieces.find((m: THREE.Object3D)=>m.userData.shipPart==='cargo-'+id));
  const masks=required(part('screen').material.map, 'masks');
  let disposals=0;
  masks.addEventListener('dispose',()=>disposals++);
  t.after(()=>{
    decks.dispose();
    assert.equal(disposals,1);
  });
  function show(crates: number[],stencil: number=0) {
    decks.update({actions:{crates,stencil}});
    decks.scene.updateMatrixWorld();
  }
  function aim(from: readonly number[],to: readonly number[]) {
    const ray=new THREE.Raycaster(point(from),point(to).sub(point(from)).normalize());
    const hits=ray.intersectObjects(pieces.filter((o: THREE.Object3D)=>o.visible));
    assert.ok(hits.length>0);
    if(hits.length>1) assert.ok(hits[1].distance-hits[0].distance>1e-5,'two exposed surfaces at the same depth');
    return hits;
  }
  return {decks,part,masks,show,aim};
}

test('the hood selects the matching die on folded cloth and flat fallback keeps all three marks',t=>{
  const {decks,part,masks,show,aim}=cargo(t);
  const screen=part('screen'),uv=screen.geometry.attributes.uv,original=uv.array.slice();
  const {data,width,height}=required(masks, 'masks').image;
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
        assert.equal((hit.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.map,masks);
        assert.equal(Math.floor(required(hit.uv, 'hit.uv').x*3),i);
      }
      assert.ok(near(part('hood').position.y,(i-1)*.059));
      assert.ok(uv instanceof THREE.BufferAttribute);
      const version=uv.version;
      show([0,0,0],i);
      assert.equal(uv.version,version);
    }
    assert.deepEqual(uv.array,original);
  }
});

test('each lid pivots inside its crate bay, clear of the aisle and suspended lantern',t=>{
  const {part,show}=cargo(t);
  const chest=required(OBSTACLES.find(o=>o.id==='sea-chest'), 'chest');
  for(let j=0;j<=24;j++) {
    show([j/24,(24-j)/24,j/24]);
    const glass=part('glass');
    assert.equal(glass.position.y,part('model').position.y);
    // Measure clearance along the rotating lid normal, including its battens.
    const lid=part('lid-2'), local=lid.matrixWorld.clone().invert().multiply(glass.matrixWorld);
    const vertices=glass.geometry.attributes.position, v=new THREE.Vector3();
    for(let k=0;k<vertices.count;k++) {
      v.fromBufferAttribute(vertices,k);
      if(j===24) assert.ok(v.y+glass.position.y> -4.018,'whole bottle above the rim');
      assert.ok(v.applyMatrix4(local).y< -4.036,'the glass clears the lid throughout the lift');
    }
    let edge=chest.s0;
    for(const [i,[s]] of [...crateViews.entries()].sort((a,b)=>a[1][0]-b[1][0])) {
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

test('the walking eye sees the raised ship between two ranks of stores',t=>{
  const {part,show,aim}=cargo(t);
  show([0,0,1],2);
  const eye=shipEye({surface:'hold',position:[15.46,.77]});
  for(const [target,brightness] of [[[15.369,2.395,-3.921],8],[[15.465,2.408,-3.875],2]] as const) {
    const [glass,ship]=aim(eye,target);
    assert.equal(glass.object,part('glass'));
    assert.equal(ship.object,part('model'));
    assert.ok((ship.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.attributes.color.getX(required(ship.face, 'ship.face').a)>brightness,'stern light and sail');
  }
  for(const [s,p] of [[13.11,3.112],[17.47,2.902]]) {
    const [bung]=aim(eye,[s,p,-3.775]);
    assert.ok(near(-bung.point.z,p));
  }
  for(const knee of [[13.5,3.81,-2.858],[18,3.88,-2.958]]) {
    const [rib]=aim(eye,knee);
    assert.equal(rib.object.userData.shipRoom,'12');
    assert.ok(-rib.point.z>3.6 && -rib.point.z<4);
  }
  const stand=(s: number,p: number)=>({surface:'hold',position:[s,p],yaw:0,pitch:0});
  const gap=stand(14.2,3.74);
  assert.ok(shipRoute(stand(15.5,3.74),gap));
  assert.ok(shipRoute(gap,stand(14.2,1.5)));
});

test('each lower cask shows its bung and the two fish chocks clear of the aisle',t=>{
  const {aim,show}=cargo(t);
  show([0,0,0]);
  const casks=required(OBSTACLES.find(o=>o.id==='barrels'), 'casks');
  for(const s of [21.03,21.85,22.67]) {
    const eye=[s+.018,-1.355,-4.22];
    const [bung]=aim(eye,[s,-2.229,-4.355]);
    assert.ok(near(bung.point.z,2.223));
    for(const side of [-1,1]) {
      const [carving,wood]=aim(eye,[s+side*.195,-2.145,-4.858]);
      assert.ok(-carving.point.z<casks.p1 && near(wood.point.z,2.152));
      assert.ok((carving.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.attributes.color.getX(required(carving.face, 'carving.face').a)<.04);
    }
  }
});

test('any combination uncovers the corresponding instrument and one finite ship with a lit stern',t=>{
  const {part,decks,show,aim}=cargo(t);
  const targets=[[14.893,2.582,-4.078],[16.234,2.402,-4.137],[15.369,2.395,-4.157]];
  const glass=part('glass'),model=part('model');
  assert.equal(decks.scene.children.filter((m: THREE.Object3D)=>m.userData.shipPart==='cargo-model').length,1);
  assert.ok(required(model.geometry.index, 'model.geometry.index').count/3<1000);
  for(const flat of [false,true]) {
    if(flat) decks.fallBack();
    assert.ok(glass.material.transparent && glass.material.opacity<.5);
    for(let state=0;state<8;state++) {
      const crates=crateViews.map((_,i)=>(state>>i)&1);
      show(crates);
      assert.equal(model.visible,!!crates[2]);
      assert.equal(glass.visible,model.visible);
      for(const [i,eye] of crateViews.entries()) {
        const [s,p,h]=targets[i];
        const [first,second]=aim(eye,[s,p,h+(i===2?model.position.y:0)]);
        if(!crates[i]) assert.equal(first.object,part('lid-'+i));
        else if(i===2) {
          assert.equal(first.object,glass);
          assert.equal(second.object,model);
          assert.ok(model.geometry.attributes.color.getX(required(second.face, 'second.face').a)>8,'stern lamp');
        } else {
          assert.equal(first.object.userData.shipPart,'detail');
          const color=(first.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.attributes.color;
          assert.ok(i?color.getZ(required(first.face, 'first.face').a)>.4:color.getX(required(first.face, 'first.face').a)>1);
        }
      }
    }
  }
});

test('portrait inspection keeps the raised bottle and cork inside the phone frame',t=>{
  const {part,show}=cargo(t);
  const pose={surface:'hold',position:[15.46,1.22],yaw:0,pitch:-.4};
  const camera=new THREE.PerspectiveCamera(75,390/844,.04,120);
  const c=createShipActions(null,null,camera,null);
  t.after(()=>c.dispose());
  c.sync(pose,true);
  assert.ok(c.activate('cargo'));
  assert.ok(c.activate('crate-3'));
  for(let i=0;i<15;i++) c.step(pose,{},.1);
  assert.equal(c.state.view,'crate2');
  const view=c.update(pose);
  camera.position.set(...toThree(shipEye(view, 'eyeHeight' in view && typeof view.eyeHeight === 'number' ? view.eyeHeight : undefined)));
  camera.rotation.set(view.pitch,-view.yaw,0,'YXZ');
  camera.updateMatrixWorld();
  show(c.state.crates);
  for(const mesh of [part('model'),part('glass')]) {
    const vertices=mesh.geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
      const v=new THREE.Vector3().fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).project(camera);
      assert.ok(Math.abs(v.x)<.94 && Math.abs(v.y)<.9 && v.z<1);
    }
  }
});
